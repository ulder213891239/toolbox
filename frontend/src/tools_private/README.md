# Local Private Frontend Tools (`tools_private/`)

Optional web UI pages for your private tools go here:

```text
frontend/src/tools_private/<my-tool>/index.tsx
```

- Everything in this directory (except this `README.md`) is ignored by `.gitignore` and will **never** be committed.
- `frontend/src/core/registry.ts` automatically discovers tools here alongside `frontend/src/tools/`.
