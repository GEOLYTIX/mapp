WITH totals AS (
    SELECT
        dwelling_ownhome::numeric AS dwelling_ownhome,
        dwelling_socialrented::numeric AS dwelling_socialrented,
        dwelling_privaterented::numeric AS dwelling_privaterented,
        dwelling_rentfree::numeric AS dwelling_rentfree,
        -- The total is null if any category is unknown. Shares of the known categories would be overstated.
        NULLIF((dwelling_ownhome + dwelling_socialrented + dwelling_privaterented + dwelling_rentfree)::numeric, 0) AS total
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
    WHERE total IS NOT NULL
)

SELECT
    ARRAY[json_build_object('data', ARRAY[dwelling_ownhome, dwelling_socialrented, dwelling_privaterented, dwelling_rentfree])] AS datasets,
    ARRAY['Own Home', 'Social Rented', 'Private Rented', 'Rent Free'] AS labels
FROM x;
