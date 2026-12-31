const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

// Collect every field configured in a layer [eg. infoj, theme, label, hover].
function collectFields(value, fields = new Set()) {
    if (!value || typeof value !== 'object') return fields;

    for (const [key, entry] of Object.entries(value)) {
        if (key === 'field' || key === 'fields' || key === 'default_fields') {
            [entry].flat().forEach(field => typeof field === 'string' && fields.add(field));
        }
        collectFields(entry, fields);
    }

    return fields;
}

module.exports = _ => {

    // The host may provide the composed layer object instead of the layer key.
    const layer = _.layer instanceof Object
        ? _.layer
        : _.workspace?.locales?.[_.locale]?.layers?.[_.layer];

    if (!layer) {
        throw new Error(`Unknown layer: ${_.locale}/${_.layer}`);
    }

    // Only a geometry configured in the workspace layer may be requested.
    const geoms = [layer.geom, ...Object.values(layer.geoms || {})].filter(Boolean);
    const geom = _.geom || layer.geom;

    if (!geoms.includes(geom)) {
        throw new Error(`Invalid geometry: ${geom}`);
    }

    const templates = _.workspace.templates || {};
    const allowedFields = collectFields(layer);

    if (typeof layer.cluster?.label === 'string') {
        allowedFields.add(layer.cluster.label);
    }

    // Get fields array from query params.
    const fields = [_.fields || []]
        .flat()
        .flatMap(field => String(field).split(','))
        .map(field => field.trim())
        .filter(Boolean)
        .map(field => {
            if (!allowedFields.has(field)) {
                throw new Error(`Disallowed field name: ${field}`);
            }
            // A field template provides a field expression. A query template is not a field.
            const expression = _.fieldsMap?.get(field)
                || (Object.hasOwn(templates, field) && templates[field]?.field);

            if (expression && expression !== field) return expression;

            if (!IDENTIFIER_RE.test(field)) {
                throw new Error(`Invalid field name: ${field}`);
            }
            return field;
        });

    return `
        SELECT
        NULL AS id,
        ST_AsText(${geom}) AS geometry${fields.length ? `, ${fields.join(', ')}` : ''}
        FROM \${table}
        WHERE ${geom} IS NOT NULL \${filter};`
  }
