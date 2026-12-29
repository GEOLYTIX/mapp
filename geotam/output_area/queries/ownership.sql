WITH totals AS (
    SELECT
        COALESCE(dwelling_ownhome, 0)::numeric AS dwelling_ownhome,
        COALESCE(dwelling_socialrented, 0)::numeric AS dwelling_socialrented,
        COALESCE(dwelling_privaterented, 0)::numeric AS dwelling_privaterented,
        COALESCE(dwelling_rentfree, 0)::numeric AS dwelling_rentfree,
        NULLIF((COALESCE(dwelling_ownhome, 0) + COALESCE(dwelling_socialrented, 0) + COALESCE(dwelling_privaterented, 0) + COALESCE(dwelling_rentfree, 0))::numeric, 0) AS total
    FROM ${table}
    WHERE id = %{id}
),
x AS (
    SELECT
        round((dwelling_ownhome / total) * 100, 0) AS dwelling_ownhome,
        round((dwelling_socialrented / total) * 100, 0) AS dwelling_socialrented,
        round((dwelling_privaterented / total) * 100, 0) AS dwelling_privaterented,
        round((dwelling_rentfree / total) * 100, 0) AS dwelling_rentfree
    FROM totals
)

SELECT
    ARRAY[json_build_object('data', ARRAY[dwelling_ownhome, dwelling_socialrented, dwelling_privaterented, dwelling_rentfree])] AS datasets,
    ARRAY['Own Home', 'Social Rented', 'Private Rented', 'Rent Free'] AS labels
FROM x;
