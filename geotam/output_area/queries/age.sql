WITH totals AS (
    SELECT
        age0to17::numeric AS age0to17,
        age18to19::numeric AS age18to19,
        age20to24::numeric AS age20to24,
        age25to29::numeric AS age25to29,
        age30to44::numeric AS age30to44,
        age45to59::numeric AS age45to59,
        age60to74::numeric AS age60to74,
        age75plus::numeric AS age75plus,
        -- The total is null if any category is unknown. Shares of the known categories would be overstated.
        NULLIF((age0to17 + age18to19 + age20to24 + age25to29 + age30to44 + age45to59 + age60to74 + age75plus)::numeric, 0) AS total
    FROM ${table}
    WHERE id = %{id}
),
x AS (
    SELECT
        round((age0to17 / total) * 100, 0) AS age0to17,
        round((age18to19 / total) * 100, 0) AS age18to19,
        round((age20to24 / total) * 100, 0) AS age20to24,
        round((age25to29 / total) * 100, 0) AS age25to29,
        round((age30to44 / total) * 100, 0) AS age30to44,
        round((age45to59 / total) * 100, 0) AS age45to59,
        round((age60to74 / total) * 100, 0) AS age60to74,
        round((age75plus / total) * 100, 0) AS age75plus
    FROM totals
    WHERE total IS NOT NULL
)

SELECT
    ARRAY[json_build_object('data', ARRAY[age0to17, age18to19, age20to24, age25to29, age30to44, age45to59, age60to74, age75plus])] AS datasets
FROM x;
