# MUXARO Tools API and MCP

MUXARO publishes the searchable tool catalog over HTTP and MCP. The catalog contains the full browser tool directory. Remote execution is enabled only for tools with an API adapter; browser-only tools are labeled as such so clients do not mistake a link for a working remote call.

## API key

Generate a key with `node apps/web/scripts/generate-muxaro-api-key.mjs`. Store it as `MUXARO_API_KEY` in the server environment (for local development, `apps/web/.env.local`; for hosting, the deployment's encrypted environment-variable settings). The server never returns configured keys. It accepts either `Authorization: Bearer <key>` or `x-api-key: <key>`. Multiple keys can be configured as comma or newline separated `MUXARO_API_KEYS` for rotation.

When at least one key is configured, the tools REST API and MCP endpoint require it. Without a configured key, those endpoints retain their current public access behavior. Keep the key in a server secret manager and avoid placing it in browser code, public MCP settings, or source control.

## HTTP API

### Discover tools

`GET /api/v1/tools?q=pdf&domain=pdf&limit=20`

Returns tool IDs, descriptions, categories, routes, keywords, execution mode, and processing details. `q`, `domain`, and `limit` are optional. The maximum result limit is 100.

### Inspect a file

`POST /api/v1/tools`

```json
{
  "toolId": "dev/file-inspector",
  "args": {
    "fileName": "document.pdf",
    "mimeType": "application/pdf",
    "contentBase64": "JVBERi0xLjQK..."
  }
}
```

The endpoint detects common file signatures, compares the signature with the extension, reports MIME and file size, returns a 512-byte hex/ASCII preview, and calculates SHA-256. Files are processed in request memory and are not persisted. The maximum decoded file size is 8 MiB. The public endpoint applies a best-effort limit of 30 inspections per IP per hour per running application instance. For production use at larger scale, put a shared rate limiter and authentication/API keys at the edge.

## MCP server

Connect an MCP-compatible client to `https://<your-muxaro-host>/api/v1/mcp` using Streamable HTTP. The server supports the MCP `2025-11-25` protocol version and stateless JSON responses.

Available MCP tools:

- `muxaro_search_tools`: search the complete catalog and see remote execution availability.
- `muxaro_get_tool`: retrieve metadata for one tool ID, such as `pdf/compress`.
- `muxaro_inspect_file`: inspect base64 file bytes using the same 8 MiB limit as the HTTP API.

The catalog can also be read as the `muxaro://tools/catalog` MCP resource. Only `dev/file-inspector` currently has remote execution. Other tools can be discovered and opened in the MUXARO browser app; their browser execution is not exposed remotely yet.

## OpenAPI

The generated OpenAPI description is at `GET /api/v1/openapi`. It describes catalog discovery, file inspection, and the MCP endpoint.

## Example MCP client configuration

Use the equivalent remote HTTP MCP configuration supported by your client:

```json
{
  "mcpServers": {
    "muxaro": {
      "url": "https://<your-muxaro-host>/api/v1/mcp"
    }
  }
}
```

MCP clients differ in how they configure remote HTTP servers; use this URL in the client's Streamable HTTP server field. Do not place secrets in the URL. The public discovery and current file inspection tools do not require credentials.
