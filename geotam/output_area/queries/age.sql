WITH totals AS (
    SELECT
        COALESCE(age0to17, 0)::numeric AS age0to17,
        COALESCE(age18to19, 0)::numeric AS age18to19,
        COALESCE(age20to24, 0)::numeric AS age20to24,
        COALESCE(age25to29, 0)::numeric AS age25to29,
        COALESCE(age30to44, 0)::numeric AS age30to44,
        COALESCE(age45to59, 0)::numeric AS age45to59,
        COALESCE(age60to74, 0)::numeric AS age60to74,
        COALESCE(age75plus, 0)::numeric AS age75plus,
        NULLIF((COALESCE(age0to17, 0) + COALESCE(age18to19, 0) + COALESCE(age20to24, 0) + COALESCE(age25to29, 0) + COALESCE(age30to44, 0) + COALESCE(age45to59, 0) + COALESCE(age60to74, 0) + COALESCE(age75plus, 0))::numeric, 0) AS total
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
)

SELECT
    ARRAY[json_build_object('data', ARRAY[age0to17, age18to19, age20to24, age25to29, age30to44, age45to59, age60to74, age75plus])] AS datasets
FROM x;
