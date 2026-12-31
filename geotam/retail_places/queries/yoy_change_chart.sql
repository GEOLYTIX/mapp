WITH
TARGET_RP AS (
    SELECT gor, type, json_array
    FROM geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp
    WHERE rpid = %{id}
),

LOCATION_RAW AS (
    SELECT DISTINCT ON (date_trunc('month', (elem->>'month')::date))
        date_trunc('month', (elem->>'month')::date)::date AS month_date,
        NULLIF(elem->>'yoy', '')::numeric AS yoy
    FROM TARGET_RP r
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(r.json_array::jsonb, 'null'), '[]')) WITH ORDINALITY AS e(elem, ord)
    WHERE NULLIF(elem->>'month', '') IS NOT NULL
    ORDER BY date_trunc('month', (elem->>'month')::date), (elem->>'month')::date DESC, ord DESC
),

REGION_RAW AS (
    SELECT DISTINCT ON (date_trunc('month', (elem->>'month')::date))
        date_trunc('month', (elem->>'month')::date)::date AS month_date,
        NULLIF(elem->>'yoy', '')::numeric AS yoy
    FROM TARGET_RP r
    INNER JOIN geodata.uk_glx_geodata_retail_place_footfall_tracker_aggregate a
        ON a.agg_value = r.gor
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(a.json_array::jsonb, 'null'), '[]')) WITH ORDINALITY AS e(elem, ord)
    WHERE NULLIF(elem->>'month', '') IS NOT NULL
    ORDER BY date_trunc('month', (elem->>'month')::date), (elem->>'month')::date DESC, ord DESC
),

RP_TYPE_RAW AS (
    SELECT DISTINCT ON (date_trunc('month', (elem->>'month')::date))
        date_trunc('month', (elem->>'month')::date)::date AS month_date,
        NULLIF(elem->>'yoy', '')::numeric AS yoy
    FROM TARGET_RP r
    INNER JOIN geodata.uk_glx_geodata_retail_place_footfall_tracker_aggregate a
        ON a.agg_value = r.type
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(a.json_array::jsonb, 'null'), '[]')) WITH ORDINALITY AS e(elem, ord)
    WHERE NULLIF(elem->>'month', '') IS NOT NULL
    ORDER BY date_trunc('month', (elem->>'month')::date), (elem->>'month')::date DESC, ord DESC
),

CALENDAR AS (
    SELECT
        month_date,
        to_jsonb(to_char(month_date, 'YYYY-MM-DD')) AS month,
        CONCAT(TO_CHAR(month_date, 'Mon'), ' ', TO_CHAR(month_date, 'YYYY')) AS month_label
    FROM (
        SELECT month_date
        FROM (
            SELECT month_date FROM LOCATION_RAW
            UNION
            SELECT month_date FROM REGION_RAW
            UNION
            SELECT month_date FROM RP_TYPE_RAW
        ) all_months
        ORDER BY month_date DESC
        LIMIT 24
    ) recent_months
    ORDER BY month_date ASC
),

ALIGNED AS (
    SELECT
        c.month_date,
        c.month,
        c.month_label,
        l.yoy AS location_yoy,
        reg.yoy AS region_yoy,
        rt.yoy AS rp_type_yoy
    FROM CALENDAR c
    LEFT JOIN LOCATION_RAW l ON l.month_date = c.month_date
    LEFT JOIN REGION_RAW reg ON reg.month_date = c.month_date
    LEFT JOIN RP_TYPE_RAW rt ON rt.month_date = c.month_date
)

SELECT
  ARRAY[
    json_build_object(
      'data',
      COALESCE(array_agg(location_yoy * 100 ORDER BY month_date ASC), ARRAY[]::numeric[]),
      'month',
      COALESCE(array_agg(month ORDER BY month_date ASC), ARRAY[]::jsonb[]),
      'label',
      'Location YOY Change %',
      'backgroundColor',
      'rgba(41,121,255, 0.1)',
      'borderColor',
      'rgba(41,121,255, 0.7)',
      'pointBackgroundColor',
      'rgba(41,121,255, 0.5)',
      'pointRadius',
      3,
      'hoverRadius',
      8,
      'tension',
      0.7
    ),
    json_build_object(
      'data',
      COALESCE(array_agg(region_yoy * 100 ORDER BY month_date ASC), ARRAY[]::numeric[]),
      'month',
      COALESCE(array_agg(month ORDER BY month_date ASC), ARRAY[]::jsonb[]),
      'label',
      'Region Aggregate YOY Change %',
      'backgroundColor',
      'rgba(183,28,28, 0.2)',
      'borderColor',
      'rgb(183,28,28)',
      'pointBackgroundColor',
      'rgba(183,28,28, 0.5)',
      'pointStyle',
      'rect',
      'pointRadius',
      3,
      'hoverRadius',
      8,
      'tension',
      0.7
    ),
    json_build_object(
      'data',
      COALESCE(array_agg(rp_type_yoy * 100 ORDER BY month_date ASC), ARRAY[]::numeric[]),
      'month',
      COALESCE(array_agg(month ORDER BY month_date ASC), ARRAY[]::jsonb[]),
      'label',
      'RP Type Aggregate YOY Change %',
      'backgroundColor',
      'rgba(67,160,71, 0.1)',
      'borderColor',
      'rgba(67,160,71, 0.7)',
      'pointBackgroundColor',
      'rgba(67,160,71, 0.7)',
      'pointStyle',
      'triangle',
      'pointRadius',
      3,
      'hoverRadius',
      8,
      'tension',
      0.7
    )
  ] AS datasets,
  COALESCE(array_agg(month_label ORDER BY month_date ASC), ARRAY[]::text[]) AS labels
FROM ALIGNED;
