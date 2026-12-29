WITH totals AS (
    SELECT
        COALESCE(housetype_houses, 0)::numeric AS housetype_houses,
        COALESCE(housetype_flats, 0)::numeric AS housetype_flats,
        COALESCE(housetype_other, 0)::numeric AS housetype_other,
        NULLIF((COALESCE(housetype_houses, 0) + COALESCE(housetype_flats, 0) + COALESCE(housetype_other, 0))::numeric, 0) AS total
    FROM ${table}
    WHERE id = %{id}
),
x AS (
    SELECT
        round((housetype_houses / total) * 100, 0) AS housetype_houses,
        round((housetype_flats / total) * 100, 0) AS housetype_flats,
        round((housetype_other / total) * 100, 0) AS housetype_other
    FROM totals
)

SELECT ARRAY[json_build_object('data', ARRAY[housetype_houses, housetype_flats, housetype_other])] AS datasets
FROM x;