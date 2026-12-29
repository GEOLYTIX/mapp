const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

module.exports = _ => {

    const layer = _.workspace?.locales?.[_.locale]?.layers?.[_.layer];

    if (!layer) {
        throw new Error(`Unknown layer: ${_.locale}/${_.layer}`);
    }

    const geom = _.geom || layer.geom;

    if (typeof geom !== 'string' || !IDENTIFIER_RE.test(geom)) {
        throw new Error(`Invalid geometry column: ${geom}`);
    }

    const templates = _.workspace?.templates || {};
    const allowedInfojFields = Array.isArray(layer.infoj)
        ? new Set(layer.infoj.map(entry => entry?.field).filter(Boolean))
        : null;

    // Get fields array from query params.
    const fields = typeof _.fields === 'string'
        ? _.fields
            .split(',')
            .map(field => field.trim())
            .filter(Boolean)
            .map(field => {
                if (templates[field]?.template) return templates[field].template;
                if (!IDENTIFIER_RE.test(field)) {
                    throw new Error(`Invalid field name: ${field}`);
                }
                if (allowedInfojFields && !allowedInfojFields.has(field)) {
                    throw new Error(`Disallowed field name: ${field}`);
                }
                return field;
            })
        : [];

    return `
        SELECT
        NULL AS id,
        ST_AsText(${geom}) AS geometry${fields.length ? `, ${fields.join(', ')}` : ''}
        FROM \${table}
        WHERE ${geom} IS NOT NULL \${filter};`
  }
