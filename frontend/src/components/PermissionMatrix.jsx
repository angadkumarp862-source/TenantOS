import React, { useMemo } from 'react';

const ACTIONS = ['create', 'read', 'update', 'delete', 'manage'];

/**
 * Dynamic checkbox-based permission matrix (Module x Action) populated from backend permissions.
 */
function PermissionMatrix({ permissions = [], selected = [], onChange, disabled = false }) {
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const perm of permissions) {
      const resource = perm.resource || perm.subject;
      if (!map.has(resource)) {
        map.set(resource, {});
      }
      map.get(resource)[perm.action] = perm;
    }
    return Array.from(map.entries());
  }, [permissions]);

  const togglePermission = (permissionName) => {
    if (disabled || !onChange) return;
    const next = new Set(selectedSet);
    if (next.has(permissionName)) {
      next.delete(permissionName);
    } else {
      next.add(permissionName);
    }
    onChange(Array.from(next));
  };

  const toggleRow = (actionsMap) => {
    if (disabled || !onChange) return;
    const rowNames = Object.values(actionsMap).map((p) => p.permissionName);
    const allChecked = rowNames.every((name) => selectedSet.has(name));
    const next = new Set(selectedSet);
    rowNames.forEach((name) => {
      if (allChecked) next.delete(name);
      else next.add(name);
    });
    onChange(Array.from(next));
  };

  if (!grouped.length) {
    return <p className="muted-text text-sm">No permissions available.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table matrix-table">
        <thead>
          <tr>
            <th>Module</th>
            {ACTIONS.map((action) => (
              <th key={action} className="text-center">
                {action.charAt(0).toUpperCase() + action.slice(1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grouped.map(([resource, actionsMap]) => {
            const rowNames = Object.values(actionsMap).map((p) => p.permissionName);
            const allRowChecked = rowNames.length > 0 && rowNames.every((n) => selectedSet.has(n));
            return (
              <tr key={resource}>
                <td>
                  <button
                    type="button"
                    className="matrix-module-btn"
                    onClick={() => toggleRow(actionsMap)}
                    disabled={disabled}
                    title={allRowChecked ? `Clear ${resource}` : `Select all ${resource}`}
                  >
                    {resource}
                  </button>
                </td>
                {ACTIONS.map((action) => {
                  const perm = actionsMap[action];
                  if (!perm) {
                    return (
                      <td key={action} className="text-center matrix-na">
                        —
                      </td>
                    );
                  }
                  const checked = selectedSet.has(perm.permissionName);
                  return (
                    <td key={action} className="text-center">
                      <label className="matrix-checkbox" title={perm.description}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => togglePermission(perm.permissionName)}
                        />
                      </label>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default PermissionMatrix;
