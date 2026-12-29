WITH totals AS (
    SELECT
        COALESCE(abhrp, 0)::numeric AS abhrp,
        COALESCE(c1hrp, 0)::numeric AS c1hrp,
        COALESCE(c2hrp, 0)::numeric AS c2hrp,
        COALESCE(dehrp, 0)::numeric AS dehrp,
        NULLIF((COALESCE(abhrp, 0) + COALESCE(c1hrp, 0) + COALESCE(c2hrp, 0) + COALESCE(dehrp, 0))::numeric, 0) AS total
    FROM ${table}
    WHERE id = %{id}
),
x AS (
    SELECT
        round((abhrp / total) * 100, 0) AS abhrp,
        round((c1hrp / total) * 100, 0) AS c1hrp,
        round((c2hrp / total) * 100, 0) AS c2hrp,
        round((dehrp / total) * 100, 0) AS dehrp
    FROM totals
)

SELECT
    ARRAY[json_build_object('data', ARRAY[abhrp, c1hrp, c2hrp, dehrp])] AS datasets
FROM x;