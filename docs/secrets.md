# User secrets

Open Settings and select Manage secrets. Use a unique name for each credential.
All sessions, agents and API keys for your TaskAI account have the same read and write access.
Revoke untrusted API keys before you add a secret. Never put confidential data in a name.
Names and versions are visible in the database. Values are encrypted.

The list contains names and versions only. Select Replace to change a value.
If another agent saves first, refresh the list and check the new version before you try again.
Changing the saved value does not revoke the previous credential at its issuer.

## Operation

Use TLS. Disable request and response body logging for these endpoints at every proxy and tracing service.
Provision TASKAI_VAULT_KEY from a secret manager on each TaskAI API replica.
Use the same 32 random bytes encoded as 64 hex characters. Keep this key separate from the database, backups and JWT key.
Back it up securely before the first use. The vault returns HTTP 503 without a valid key.
Do not replace the key without rewrapping all user keys. Loss of this key makes values unreadable.

TaskAI wraps a random AES-256 key for each user with AES-GCM. The authenticated data includes the user ID.
For each value, AES-GCM authenticates the user ID, name and version with the user key.
The API decrypts values in server memory on authenticated reads. A compromised API server can read them.
