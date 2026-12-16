# Chats to Ecommerce Orders

Each row links a Social Chat to an Ecommerce Order. The `support` variant identifies a conversation about one purchase. RBAC Subject checks the buyer and the current store owner and serializes opening a chat for an order. The relation does not grant access by itself.

The admin table is read-only. Public Markdown, seed and dump are disabled.
