WITH totals AS (
    SELECT
        housetype_houses::numeric AS housetype_houses,
        housetype_flats::numeric AS housetype_flats,
        housetype_other::numeric AS housetype_other,
        -- The total is null if any category is unknown. Shares of the known categories would be overstated.
        NULLIF((housetype_houses + housetype_flats + housetype_other)::numeric, 0) AS total
    FROM ${table}
    WHERE id = %{id}
),
x AS (
    SELECT
        round((housetype_houses / total) * 100, 0) AS housetype_houses,
        round((housetype_flats / total) * 100, 0) AS housetype_flats,
        round((housetype_other / total) * 100, 0) AS housetype_other
    FROM totals
    WHERE total IS NOT NULL
)

SELECT ARRAY[json_build_object('data', ARRAY[housetype_houses, housetype_flats, housetype_other])] AS datasets
FROM x;