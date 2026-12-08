# UI mode

The customer, admin, and rider applications read the same mode configuration
from `shared/ui-mode.js` and `shared/ui-mode.css`.

- `redesign` is the default.
- `legacy` applies the earlier dark-and-gold brand tokens.
- Set `VITE_UI_MODE=legacy` before starting/building an app to use legacy tokens.
- Add `?uiMode=legacy` to an app URL for a per-browser preview override. The
  URL parameter takes precedence over the build setting.

For example, in PowerShell:

```powershell
$env:VITE_UI_MODE = "legacy"
npm --prefix frontend/nightowl run dev
```

The mode changes presentation tokens only. It does not change routes,
authentication, permissions, stored records, API requests, or business rules.
Legacy mode is a visual fallback, not a separate copy of every historical page.
No existing page component is removed or replaced by this mode.
