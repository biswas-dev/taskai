package api

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
)

var secretName = regexp.MustCompile("^[A-Za-z_][A-Za-z0-9_]{0,127}$")

type secretInfo struct {
	Name    string `json:"name"`
	Version int64  `json:"version"`
}

func vaultCipher(key []byte) (cipher.AEAD, error) {
	if len(key) != 32 {
		return nil, errors.New("invalid vault key")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}

// Only the winning insert sets a user's key, even when two clients create their first secret together.
func (s *Server) userCipher(ctx context.Context, owner int64, root cipher.AEAD, create bool) (cipher.AEAD, error) {
	aad := []byte(fmt.Sprintf("user-vault:v1:%d", owner))
	var wrapped []byte
	load := func() error {
		return s.db.QueryRowContext(ctx, "SELECT wrapped_key FROM user_vaults WHERE owner_id=$1", owner).Scan(&wrapped)
	}
	err := load()
	if errors.Is(err, sql.ErrNoRows) && create {
		key := make([]byte, 32)
		defer clear(key)
		if _, err = rand.Read(key); err != nil {
			return nil, err
		}
		if _, err = s.db.ExecContext(ctx, "INSERT INTO user_vaults(owner_id,wrapped_key) VALUES($1,$2) ON CONFLICT(owner_id) DO NOTHING", owner, root.Seal(nil, nil, key, aad)); err != nil {
			return nil, err
		}
		err = load()
	}
	if err != nil {
		return nil, err
	}
	key, err := root.Open(nil, nil, wrapped, aad)
	if err != nil {
		return nil, err
	}
	defer clear(key)
	return vaultCipher(key)
}

func (s *Server) HandleSecrets(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	owner, ok := GetUserID(r)
	if !ok || owner <= 0 {
		respondError(w, 401, "authentication required", "unauthorized")
		return
	}
	unavailable := func() { respondError(w, 503, "secret vault unavailable", "vault_unavailable") }
	raw, err := hex.DecodeString(os.Getenv("TASKAI_VAULT_KEY"))
	if err != nil {
		unavailable()
		return
	}
	root, err := vaultCipher(raw)
	clear(raw)
	if err != nil {
		unavailable()
		return
	}
	ctx := r.Context()
	if r.Method == http.MethodGet {
		rows, err := s.db.QueryContext(ctx, "SELECT name,version FROM user_secrets WHERE owner_id=$1 ORDER BY name", owner)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		out := []secretInfo{}
		for rows.Next() {
			var item secretInfo
			if rows.Scan(&item.Name, &item.Version) != nil {
				unavailable()
				return
			}
			out = append(out, item)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
		respondJSON(w, 200, out)
		return
	}
	name := chi.URLParam(r, "name")
	if !secretName.MatchString(name) {
		respondError(w, 400, "invalid secret name", "invalid_name")
		return
	}
	aad := func(v int64) []byte { return []byte(fmt.Sprintf("user-secret:v1:%d:%s:%d", owner, name, v)) }
	if r.Method == http.MethodPost {
		var encrypted []byte
		var version int64
		err = s.db.QueryRowContext(ctx, "SELECT ciphertext,version FROM user_secrets WHERE owner_id=$1 AND name=$2", owner, name).Scan(&encrypted, &version)
		if errors.Is(err, sql.ErrNoRows) {
			respondError(w, 404, "secret not found", "not_found")
			return
		}
		if err != nil {
			unavailable()
			return
		}
		box, err := s.userCipher(ctx, owner, root, false)
		if err != nil {
			unavailable()
			return
		}
		value, err := box.Open(nil, nil, encrypted, aad(version))
		if err != nil {
			unavailable()
			return
		}
		defer clear(value)
		respondJSON(w, 200, map[string]any{"value": string(value), "version": version})
		return
	}
	var in struct {
		Value   string `json:"value"`
		Version *int64 `json:"version"`
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 128<<10))
	defer clear(data)
	if err != nil || !utf8.Valid(data) || json.Unmarshal(data, &in) != nil || in.Version == nil || *in.Version < 0 || *in.Version >= 1<<53-1 || len(in.Value) == 0 || len(in.Value) > 16384 || strings.ContainsRune(in.Value, 0) {
		respondError(w, 400, "supply a version and a nonempty value up to 16384 bytes", "invalid_secret")
		return
	}
	box, err := s.userCipher(ctx, owner, root, *in.Version == 0)
	if errors.Is(err, sql.ErrNoRows) && *in.Version > 0 {
		respondError(w, 409, "secret changed, refresh before saving", "version_conflict")
		return
	}
	if err != nil {
		unavailable()
		return
	}
	next := *in.Version + 1
	encrypted := box.Seal(nil, nil, []byte(in.Value), aad(next))
	var result sql.Result
	if *in.Version == 0 {
		result, err = s.db.ExecContext(ctx, "INSERT INTO user_secrets(owner_id,name,ciphertext,version) VALUES($1,$2,$3,1) ON CONFLICT(owner_id,name) DO NOTHING", owner, name, encrypted)
	} else {
		result, err = s.db.ExecContext(ctx, "UPDATE user_secrets SET ciphertext=$1,version=version+1 WHERE owner_id=$2 AND name=$3 AND version=$4", encrypted, owner, name, *in.Version)
	}
	if err != nil {
		unavailable()
		return
	}
	n, err := result.RowsAffected()
	if err != nil {
		unavailable()
		return
	}
	if n != 1 {
		respondError(w, 409, "secret changed, refresh before saving", "version_conflict")
		return
	}
	respondJSON(w, 200, secretInfo{name, next})
}
