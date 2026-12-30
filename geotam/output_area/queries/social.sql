WITH totals AS (
    SELECT
        abhrp::numeric AS abhrp,
        c1hrp::numeric AS c1hrp,
        c2hrp::numeric AS c2hrp,
        dehrp::numeric AS dehrp,
        -- The total is null if any category is unknown. Shares of the known categories would be overstated.
        NULLIF((abhrp + c1hrp + c2hrp + dehrp)::numeric, 0) AS total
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
    WHERE total IS NOT NULL
)

SELECT
    ARRAY[json_build_object('data', ARRAY[abhrp, c1hrp, c2hrp, dehrp])] AS datasets
FROM x;