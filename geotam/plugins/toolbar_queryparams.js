
// This is a custom toolbar queryparams for the Tabulator component
// It is used to create a slider and a dropdown to select the number of days and the month
// The query parameters are saved and the query is re-run

console.log('queryparams_toolbar')

const MIN_DAYS = 0;
const MAX_DAYS = 31;
const DEFAULT_DAYS = 10;

function registerToolbar() {
    mapp.ui.utils.tabulator ??= {
        toolbar: {},
        formatter: {}
    };
    mapp.ui.utils.tabulator.toolbar ??= {};

    Object.assign(mapp.ui.utils.tabulator.toolbar, {
        flood_queryparams: queryparams,
        queryparams
    });
}

registerToolbar();

mapp.plugins ??= {};
mapp.plugins.toolbar_queryparams = registerToolbar;

function parseValidDays(value) {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value >= MIN_DAYS && value <= MAX_DAYS
            ? value
            : null;
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!/^\d+$/.test(trimmed)) return null;
        const parsed = Number(trimmed);
        return Number.isInteger(parsed) && parsed >= MIN_DAYS && parsed <= MAX_DAYS
            ? parsed
            : null;
    }

    return null;
}

function normalizeInitialDays(value) {
    const parsed = parseValidDays(value);
    if (parsed !== null) return parsed;

    const numeric = typeof value === 'string' && value.trim() === ''
        ? NaN
        : Number(value);

    if (!Number.isFinite(numeric)) return DEFAULT_DAYS;

    return Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(numeric)));
}

function queryparams(dataview) {
    dataview.queryparams ??= {};

    const initialDays = normalizeInitialDays(dataview.queryparams.days_selected);
    dataview.queryparams.days_selected = initialDays;

    const selectedMonth =
        options.find(option => option.option === dataview.queryparams.month_selected) ||
        options[0];
    dataview.queryparams.month_selected = selectedMonth.option;
    dataview.queryparams.month_selected_pretty = selectedMonth.title[0];

    // Return a Save button to save the query parameters and re-run the query
    const saveBtn = mapp.utils.html.node`
      <button
        class="flat wide bold primary-colour"
        onclick=${() => {
            if (saveBtn.disabled) return;
            dataview.update();
        }}>Save</button>`;

    // Return a slider to select the number of days
    const slider = mapp.ui.elements.slider({
        label: 'Select the Flood Duration in Days',
        min: MIN_DAYS,
        max: MAX_DAYS,
        val: initialDays,
        numericChecks: (value) => parseValidDays(value) !== null,
        callback: (e) => {
            const validDays = parseValidDays(e);
            if (validDays === null) {
                saveBtn.disabled = true;
                return;
            }

            saveBtn.disabled = false;
            // Set the query parameter to the value of the selected days
            dataview.queryparams.days_selected = validDays;
        }
    });

    // Return a dropdown to select the month
    const dropdown = mapp.ui.elements.dropdown({
        label: 'Select the Month',
        entries: options,
        // Set the default value to the value of the query parameter (note jan = January, feb = February, etc.)
        placeholder: selectedMonth.title,
        callback: (e, entry) => {
            const matched = options.find(option => option.option === entry?.option);
            if (!matched) return;

            // Set the query parameter to the value of the selected month
            dataview.queryparams.month_selected = matched.option;
            dataview.queryparams.month_selected_pretty = matched.title[0];
        }
    });

    return mapp.utils.html`
  <div style="width: 100%;">
  <b style="display: block; width: 100%;">Select the number of days and the month to estimate the impact of floods on the selected area. This will show you the number of affected locations, and the Total Estimated Impact across the duration of the flood event.</b>
  <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
    <div style="flex: 1; text-align: center; max-width: 33%;">${slider}</div>
    <div style="flex: 1; text-align: center; max-width: 33%;">${dropdown}</div>
    <div style="flex: 1; text-align: center; max-width: 33%;">${saveBtn}</div>
  </div>
</div>
`;
}

const options = [
    {
        title: ['January'],
        option: 'jan'
    },
    {
        title: ['February'],
        option: 'feb'
    },
    {
        title: ['March'],
        option: 'mar'
    },
    {
        title: ['April'],
        option: 'apr'
    },
    {
        title: ['May'],
        option: 'may'
    },
    {
        title: ['June'],
        option: 'jun'
    },
    {
        title: ['July'],
        option: 'jul'
    },
    {
        title: ['August'],
        option: 'aug'
    },
    {
        title: ['September'],
        option: 'sep'
    },
    {
        title: ['October'],
        option: 'oct'
    },
    {
        title: ['November'],
        option: 'nov'
    },
    {
        title: ['December'],
        option: 'dec'
    }
];