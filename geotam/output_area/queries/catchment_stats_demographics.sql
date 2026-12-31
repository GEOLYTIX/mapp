select
  measure,
  category,
  rtrim(to_char(numbers, 'FM999G999G999G999G990.999'), '.') as catchment,
  national_numbers as UK,
  case when NULLIF(national_numbers, 0) is null then null else round(numbers / NULLIF(national_numbers, 0) * 100) end as Index,
  case when NULLIF(national_numbers, 0) is null then 0 else case when round(numbers / NULLIF(national_numbers, 0) * 100)< 100 then 100 - round(numbers / NULLIF(national_numbers, 0) * 100) else 0 end end underindex,
  case when NULLIF(national_numbers, 0) is null then 0 else case when round(numbers / NULLIF(national_numbers, 0) * 100)> 100 then round(numbers / NULLIF(national_numbers, 0) * 100)-100 else 0 end end overindex
from
    (select
        UNNEST(
            ARRAY [
            'Population Current (' || (select population_current_desc from geodata.uk_glx_geodata_oa_metrics_new limit 1) || ')', -- provides current year to label
            'Population 2023',
            'Population 2024',
            'Population 2025',
            'Population 2026',
            'Population 2027',
            'Households Current (' || (select population_current_desc from geodata.uk_glx_geodata_oa_metrics_new limit 1) || ')', -- provides current year to label
            'Workers',
            'White %',
            'Car Ownership %',
            'Students %',
            'House %',
            'Flats %',
            'Own Home %',
            'Social Rented %',
            'Private Rented %',
            'Social Grade AB %',
            'Social Grade C1 %',
            'Social Grade C2 %',
            'Social Grade DE %',
            'OAC - Rural Residents',
            'OAC - Cosmopolitans',
            'OAC - Ethnicity Central',
            'OAC - Multicultural Metropolitans',
            'OAC - Urbanites',
            'OAC - Suburbanites',
            'OAC - Constrained City Dwellers',
            'OAC - Hard-Pressed Living',
            'Age <18 %',
            'Age 18 -24 %',
            'Age 25 - 44 %',
            'Age 45 - 59 %',
            'Age 60+ %'
            ]
        ) AS measure,
            UNNEST(
            ARRAY [
            'Population Change',
            'Population Change',
            'Population Change',
            'Population Change',
            'Population Change',
            'Population Change',
            'Population Change',
            'Summary',
            'Summary',
            'Summary',
            'Summary',
            'Home Ownership',
            'Home Ownership',
            'Home Ownership',
            'Home Ownership',
            'Home Ownership',
            'Social Grade',
            'Social Grade',
            'Social Grade',
            'Social Grade',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'OAC Supergroups',
            'Age Profile',
            'Age Profile',
            'Age Profile',
            'Age Profile',
            'Age Profile'
            ]
        ) AS category,
	    UNNEST(numbers) as numbers,
	    UNNEST(national_numbers) as national_numbers
    from
        (select
        ARRAY [
            pop_current,
            pop_2023,
            pop_2024,
            pop_2025,
            pop_2026,
            pop_2027,
            hhd_current,
            coalesce(workers,0),
            round(white*100,1),
            round(car_ownership*100,1),
            round(students*100,1),
            round(housetype_houses*100,1),
            round(housetype_flats*100,1),
            round(dwelling_ownhome*100,1),
            round(dwelling_socialrented*100,1),
            round(dwelling_privaterented*100,1),
            round(abhrp*100,1),
            round(c1hrp*100,1),
            round(c2hrp*100,1),
            round(dehrp*100,1),
            round(oac_supergroup_1*100,1),
            round(oac_supergroup_2*100,1),
            round(oac_supergroup_3*100,1),
            round(oac_supergroup_4*100,1),
            round(oac_supergroup_5*100,1),
            round(oac_supergroup_6*100,1),
            round(oac_supergroup_7*100,1),
            round(oac_supergroup_8*100,1),
            round(age_under_18*100,1),
            round(age_18to24*100,1),
            round(age_25to44*100,1),
            round(age_45to59*100,1),
            round(age_60plus*100,1)
        ] as numbers
        from
            (SELECT
                    coalesce(sum(population_current),0) as pop_current,
                    sum((population_projection -> 'pop_2023')::numeric)         AS pop_2023,
                    sum((population_projection -> 'pop_2024')::numeric)         AS pop_2024,
                    sum((population_projection -> 'pop_2025')::numeric)         AS pop_2025,
                    sum((population_projection -> 'pop_2026')::numeric)         AS pop_2026,
                    sum((population_projection -> 'pop_2027')::numeric)         AS pop_2027,
                    coalesce(sum(hhd_current),0) as hhd_current,
                    sum(white) / NULLIF(sum(m.population_current :: numeric), 0) as white,
                    sum(carownership_perc :: numeric * hhd_current) / NULLIF(sum(m.hhd_current :: numeric), 0) as car_ownership,
                    sum(students) / NULLIF(sum(m.population_current :: numeric), 0) as students,
                    sum(housetype_houses) FILTER (WHERE housetype_houses + housetype_flats + housetype_other IS NOT NULL) / NULLIF(sum((housetype_houses + housetype_flats + housetype_other):: numeric), 0) as housetype_houses,
                    sum(housetype_flats) FILTER (WHERE housetype_houses + housetype_flats + housetype_other IS NOT NULL) / NULLIF(sum((housetype_houses + housetype_flats + housetype_other):: numeric), 0) as housetype_flats,
                    sum(dwelling_ownhome) FILTER (WHERE dwelling_ownhome + dwelling_socialrented + dwelling_privaterented IS NOT NULL) / NULLIF(sum((dwelling_ownhome + dwelling_socialrented + dwelling_privaterented):: numeric), 0) as dwelling_ownhome,
                    sum(dwelling_socialrented) FILTER (WHERE dwelling_ownhome + dwelling_socialrented + dwelling_privaterented IS NOT NULL) / NULLIF(sum((dwelling_ownhome + dwelling_socialrented + dwelling_privaterented):: numeric), 0) as dwelling_socialrented,
                    sum(dwelling_privaterented) FILTER (WHERE dwelling_ownhome + dwelling_socialrented + dwelling_privaterented IS NOT NULL) / NULLIF(sum((dwelling_ownhome + dwelling_socialrented + dwelling_privaterented):: numeric), 0) as dwelling_privaterented,
                    sum(abhrp) FILTER (WHERE abhrp + c1hrp + c2hrp + dehrp IS NOT NULL) / NULLIF(sum((abhrp + c1hrp + c2hrp + dehrp):: numeric), 0) as abhrp,
                    sum(c1hrp) FILTER (WHERE abhrp + c1hrp + c2hrp + dehrp IS NOT NULL) / NULLIF(sum((abhrp + c1hrp + c2hrp + dehrp):: numeric), 0) as c1hrp,
                    sum(c2hrp) FILTER (WHERE abhrp + c1hrp + c2hrp + dehrp IS NOT NULL) / NULLIF(sum((abhrp + c1hrp + c2hrp + dehrp):: numeric), 0) as c2hrp,
                    sum(dehrp) FILTER (WHERE abhrp + c1hrp + c2hrp + dehrp IS NOT NULL) / NULLIF(sum((abhrp + c1hrp + c2hrp + dehrp):: numeric), 0) as dehrp,
                    sum(case when oac_supergroup = 1 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_1,
                    sum(case when oac_supergroup = 2 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_2,
                    sum(case when oac_supergroup = 3 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_3,
                    sum(case when oac_supergroup = 4 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_4,
                    sum(case when oac_supergroup = 5 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_5,
                    sum(case when oac_supergroup = 6 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_6,
                    sum(case when oac_supergroup = 7 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_7,
                    sum(case when oac_supergroup = 8 then hhd_current else 0 end) / NULLIF(sum(m.hhd_current :: numeric), 0) as oac_supergroup_8,
                    round(sum(age0to17)::numeric / NULLIF(sum(population_current)::numeric, 0), 3) AS age_under_18,
                    round((sum(age18to19 + age20to24) FILTER (WHERE population_current IS NOT NULL))::numeric / NULLIF((sum(population_current) FILTER (WHERE age18to19 + age20to24 IS NOT NULL))::numeric, 0), 3) AS age_18to24,
                    round((sum(age25to29 + age30to44) FILTER (WHERE population_current IS NOT NULL))::numeric / NULLIF((sum(population_current) FILTER (WHERE age25to29 + age30to44 IS NOT NULL))::numeric, 0), 3) AS age_25to44,
                    round(sum(age45to59)::numeric / NULLIF(sum(population_current)::numeric, 0), 3)                           AS age_45to59,
                    round((sum(age60to74 + age75plus) FILTER (WHERE population_current IS NOT NULL))::numeric / NULLIF((sum(population_current) FILTER (WHERE age60to74 + age75plus IS NOT NULL))::numeric, 0), 3) AS age_60plus
                from geodata.uk_glx_geodata_oa_metrics_2021 m
                    join ${table} s on  st_intersects(s.geom_3857, m.geom_p_3857)
                where
                    s.${id_field} = %{id}) o
            cross join (
                select
                    sum(workers) as workers
                from geodata.uk_glx_geodata_workers_postcode w
                    join ${table} s on  st_intersects(s.geom_3857, w.geom_p_3857)
                where
                    s.${id_field} = %{id}
            ) w
         )site
        ,
        ( SELECT
                    ARRAY [
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    round(
                    ethnicity_white / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(car_ownership / NULLIF(population_current :: numeric, 0) * 100, 1),
                          round(
                    students / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(
                    houses / NULLIF(
                        (houses + flats + housetype_other):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    flats / NULLIF(
                        (houses + flats + housetype_other):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    ownhome / NULLIF(
                        (
                        ownhome + social_rented + private_rented
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    social_rented / NULLIF(
                        (
                        ownhome + social_rented + private_rented
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    private_rented / NULLIF(
                        (
                        ownhome + social_rented + private_rented
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    social_grade_ab_uk / NULLIF(
                        (
                        social_grade_ab_uk + social_grade_c1_uk + social_grade_c2_uk + social_grade_de_uk
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    social_grade_c1_uk / NULLIF(
                        (
                        social_grade_ab_uk + social_grade_c1_uk + social_grade_c2_uk + social_grade_de_uk
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    social_grade_c2_uk / NULLIF(
                        (
                        social_grade_ab_uk + social_grade_c1_uk + social_grade_c2_uk + social_grade_de_uk
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                    round(
                    social_grade_de_uk / NULLIF(
                        (
                        social_grade_ab_uk + social_grade_c1_uk + social_grade_c2_uk + social_grade_de_uk
                        ):: numeric,
                        0
                    ) * 100,
                    1
                    ),
                        round(oac_supergroup_1_perc:: numeric*100,1),
                        round(oac_supergroup_2_perc:: numeric*100,1),
                        round(oac_supergroup_3_perc:: numeric*100,1),
                        round(oac_supergroup_4_perc:: numeric*100,1),
                        round(oac_supergroup_5_perc:: numeric*100,1),
                        round(oac_supergroup_6_perc:: numeric*100,1),
                        round(oac_supergroup_7_perc:: numeric*100,1),
                        round(oac_supergroup_8_perc:: numeric*100,1),
                    round(
                    age_under_18_uk / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(
                    age_18to24_uk / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(
                    (age_25to29_uk + age_30to44_uk) / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(
                    age_45to59_uk / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    ),
                    round(
                    age_60plus_uk / NULLIF(population_current :: numeric, 0) * 100,
                    1
                    )
                    ] as national_numbers
                FROM
                    geodata.uk_glx_geodata_demog_national_totals_new t
             ) national_numbers
        )calc