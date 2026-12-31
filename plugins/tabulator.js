/**
# Tabulator

The tabulator plugin will supersede the `mapp.ui.utils.tabulator` dataview utilities.

The tabulator library will be imported in full from 'https://esm.sh/tabulator-tables@6.3.1'

A tabulator dataview can be created by providing a dataview object with `dataview: 'tabulator'`.

The dataview object must have a target element defined in which to render the dataview element.

The mapp.ui.Dataview() method will assign `getElementById(dataview.target)` as target if the target is defined as a string.

The `autoColumns:true` flag must be set in the table object config if no columns array has been defined.

An array of `data:[]` records can provided to be set as data during the creation of the dataview.

```json
const dataview = {
  target: 'dataview-table',
  dataview: 'tabulator',
  table: {
    autoColumns: true
  },
  data: [{id: 1, letter: 'A'},{id: 2, letter: 'B'}]
}
```

@module tabulator
*/

import {
  TabulatorFull as Tabulator,
  Module,
} from 'https://esm.sh/tabulator-tables@6.3.1';

document.head.append(mapp.utils.html.node`
  <link rel='stylesheet' href='https://unpkg.com/tabulator-tables@6.3.1/dist/css/tabulator_simple.min.css'/>`);

// Prepend the tabulator-edited style to the head.
document.head.prepend(mapp.utils.html.node`<style>
.tabulator-edited {
  background-color: var(--color-changed);
}

.header-filter-date > input {
  width: 48%;
}`);

mapp.utils.merge(mapp.dictionaries, {
  en: {
    fail_tabulator_load:
      'Failed to load Tabulator library. Please reload the browser.',
    download_csv: 'Download as CSV',
    tabulator_viewport: 'Show Data in Mapview',
    tabulator_layer_filter: 'Layer Filter',
    tabulator_export_json: 'Export as JSON',
    tabulator_clear_filter: 'Clear Filters',
    tabulator_save_edits: 'Save Edits',
    tabulator_type_to_edit: 'Type to edit',
    tabulator_clear_all: 'Clear All',
    apply: 'Apply',
  },
  de: {
    fail_tabulator_load: 'Laden des Tabulator Modules fehlgeschlagen.',
  },
  zh: {
    fail_tabulator_load: '无法加载制表符库。 请重新加载浏览器。',
  },
  zh_tw: {
    fail_tabulator_load: '無法載入定位字元庫。 請重新載入流覽器。',
  },
  pl: {
    fail_tabulator_load:
      'Nie udało się załadować biblioteki Tabulator. Otwórz ponownie przeglądarkę.',
    download_csv: 'Pobierz jako CSV',
  },
  fr: {
    fail_tabulator_load:
      'Erreur de chargement de la librairie Tabulator. Veuillez actualiser la page.',
  },
  ja: {
    fail_tabulator_load:
      'Tabulatorライブラリはロードに失敗しました。ブラウザをリロードしてください.',
  },
  es: {
    fail_tabulator_load:
      'No se pudo cargar la biblioteca Tabulator. Por favor actualice la página.',
  },
  tr: {
    fail_tabulator_load:
      'Tabulator kutuphanesi yuklenemedi. Lutfen sayfayi yenileyiniz.',
  },
  it: {
    fail_tabulator_load:
      'Errore nel caricare la libreria Tabulator. Per favore ricarica il browser',
  },
  th: {
    fail_tabulator_load:
      'ไม่สามารถโหลดไลบรารีแบบตารางได้ กรุณาโหลดเบราว์เซอร์อีกครั้ง',
  },
});

mapp.utils.versionCheck?.('4.13')
  ? console.log(`tabulator v4.13`)
  : console.warn(`Mapp version below v4.13. Please use the v4.8 tabulator plugin instead.`);

// It is possible that other modules are imported prior to the tabulator plugin module.
mapp.ui.utils.tabulator ??= {};

// Assign tabulator methods to the mapp.ui.utils.tabulator object.
Object.assign(mapp.ui.utils.tabulator, {
  create,
  setData,
  events,
  styleParams,
  select,
  columns,
});

// HeaderFilter may not be defined in the tabulator object.
mapp.ui.utils.tabulator.headerFilter ??= {};

// Assign headerFilter methods to the mapp.ui.utils.tabulator.headerFilter object.
Object.assign(mapp.ui.utils.tabulator.headerFilter, {
  like,
  numeric,
  set,
  date: dateFilter,
});

// Formatter may not be defined in the tabulator object.
mapp.ui.utils.tabulator.formatter ??= {};

// Assign formatter methods to the mapp.ui.utils.tabulator.formatter object.
Object.assign(mapp.ui.utils.tabulator.formatter, {
  toLocaleString,
  date,
  link,
  remove_row,
  select_row,
});

// Editor may not be defined in the tabulator object.
mapp.ui.utils.tabulator.editor ??= {};

// Assign editor methods to the mapp.ui.utils.tabulator.editor object.
Object.assign(mapp.ui.utils.tabulator.editor, {
  number,
  text,
  list,
});

// Toolbar may not be defined in the tabulator object.
mapp.ui.utils.tabulator.toolbar ??= {};

// Assign toolbar methods to the mapp.ui.utils.tabulator.toolbar object.
Object.assign(mapp.ui.utils.tabulator.toolbar, {
  download_csv,
  clear_table_filters,
  download_json,
  viewport,
  layerfilter,
  save_edits,
  clear_table,
  queryparams,
});

//Custom module for style column option
//TODO this needs a sample configuration and some documentation.
class StyleColumnsModule extends Module {
  static moduleName = 'styleColumns';

  constructor(table) {
    super(table);

    //Register new column options
    this.registerColumnOption('style', {});
    this.registerColumnOption('styleParams', {});
  }

  initialize() {
    //called when table is intialized, binds function to `cell-layout` event:
    //Cell with its contents is ready for aditional module bindings
    this.subscribe('cell-layout', this.initializeColumn.bind(this));
  }

  initializeColumn(cell) {
    if (typeof cell.column.definition.style === 'function') {
      //Calls style on the cell with the styleParams
      cell.column.definition.style(
        cell,
        cell.column.definition.styleParams || {}
      );
    }
  }
}

Tabulator.registerModule(StyleColumnsModule);

const tableState = new WeakMap();

// The state of saves must survive the recreation of a table.
const saveState = new WeakMap();

function getSaveState(dataview) {
  if (!saveState.has(dataview)) {
    saveState.set(dataview, {
      // The table is being cleared.
      clearing: false,

      // The table data is older than the saved data.
      stale: false,

      // The last save completes once this promise is settled.
      saving: Promise.resolve(),

      // Array<{ baseline, cell, field, rowData, value }> of the values changed with the number, text, and list editors which have not been saved.
      edits: [],

      // The edit being committed by an editor.
      commit: undefined,

      // Map<edit, item> with the last request item for each edit which is being saved.
      submitted: new Map(),
    });
  }
  return saveState.get(dataview);
}

/**
@function create
@description
The create method will initialise a Tabulator object from a dataview object.
@param {Object} dataview The tabulator object
@returns {Promise} A promise that resolves when the Tabulator object has been created.
*/
async function create(dataview) {
  if (typeof dataview.table !== 'object') {
    console.warn(`Dataview object must have table object defined.`);
    return;
  }

  // The location view, a queryCheck, or a tab may create the table again at any time.
  if (keepTable(dataview)) return;

  // Apply tabulator column methods
  mapp.ui.utils.tabulator.columns(dataview);

  // Disconnect any previous resize observer on dynamic recreation.
  dataview.resizeObserver?.disconnect();

  // Await initialisation of Tabulator object.
  // TODO Document and/or removed commented options.
  const table = new Tabulator(dataview.target, {
    //renderVertical: 'basic',
    //renderHorizontal: 'virtual',

    selectableRows: false,
    toolbar: {},
    //data: dataview.data,
    ...dataview.table,
  });

  dataview.Tabulator = table;
  getSaveState(dataview).edits = [];

  const state = {
    built: false,
    destroyed: false,
    hasPending: false,
    pendingData: undefined,
  };
  tableState.set(table, state);

  table.on('tableDestroyed', () => {
    state.destroyed = true;
    state.hasPending = false;
    state.pendingData = undefined;
    if (dataview.Tabulator === table) {
      dataview.resizeObserver?.disconnect();
    }
  });

  // Check if the dataview.Tabulator has pagination:true but no paginationSize, set it to 100
  if (table.pagination && !table.paginationSize) {
    table.paginationSize = 100;
  }

  // Install setData immediately so fast responses arriving before tableBuilt are buffered.
  dataview.setData = mapp.ui.utils.tabulator.setData;

  // Await for the Tabulator table instance to be built (or destroyed) in Promise
  await new Promise((resolve) => {
    table.on('tableBuilt', resolve);
    table.on('tableDestroyed', resolve);
  });

  if (state.destroyed || dataview.Tabulator !== table) {
    return;
  }

  state.built = true;

  // TODO Document scrollHorizontal method. What does it do? Is this needed?
  table.on('scrollHorizontal', (left) => {
    const ul_parents = table.element.querySelectorAll('.ul-parent');

    // Get the table element bounds.
    const table_bounds = table.element.getBoundingClientRect();

    for (const ul_parent of ul_parents) {
      // Get the ul_parent bounds.
      const header_bounds = ul_parent.getBoundingClientRect();

      // Get ul element itself
      const ul = ul_parent.querySelector('ul');

      // The ul may not exist if populated from a query.
      if (ul) {
        // Set fixed element to be the difference of the parent and table bounds on scroll.
        ul.style.left = `${header_bounds.left - table_bounds.left}px`;
      }
    }
  });

  // Table will not automatically redraw on resize.
  if (dataview.table.autoResize === false) {
    let debounce = 0;

    // debounce resizeOberserver by 800.
    dataview.resizeObserver = new ResizeObserver(() => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (dataview.Tabulator === table && !state.destroyed && dataview.target.offsetHeight > 9) {
          table.redraw();
        }
      }, 800);
    });

    dataview.resizeObserver.observe(dataview.target);
  }

  // The edit must be recorded before other events are called.
  table.on('cellEdited', () => recordCommit(dataview));

  // Data may have been deferred while the editor was open.
  table.on('cellEditCancelled', () => refreshStale(dataview));

  // The edits of a removed row can not be saved.
  table.on('rowDeleted', (row) => {
    if (dataview.Tabulator !== table) return;
    const saves = getSaveState(dataview);
    const removed = addRowData(new Set(), table, row.getData());
    saves.edits = saves.edits.filter((edit) => !removed.has(edit.rowData));
    updateSaveButton(dataview);
    refreshStale(dataview);
  });

  // Assign tabulator events from object.
  mapp.ui.utils.tabulator.events(dataview);

  // Flush buffered data or initial dataview.data.
  if (state.hasPending) {
    dataview.setData(state.pendingData);
    state.hasPending = false;
    state.pendingData = undefined;
  } else if (dataview.data) {
    dataview.setData(dataview.data);
  }
}

// The edits can be saved with the default method. A custom on_save method is responsible for the edits of its table.
function hasDefaultSave(dataview) {
  const save_edits = dataview.toolbar?.save_edits;

  return (
    Boolean(save_edits) &&
    typeof save_edits.on_save !== 'function' &&
    Boolean(getSaveButton(dataview))
  );
}

// A table with edits which have not been saved, or whose saved data is being requested, must not be created again.
function keepTable(dataview) {
  const table = dataview.Tabulator;
  const state = table && tableState.get(table);

  if (!state?.built || state.destroyed) return false;
  if (table.element !== dataview.target) return false;
  if (!hasDefaultSave(dataview)) return false;

  return getSaveState(dataview).refreshing || isTableEditing(dataview);
}

/**
@function events
@description
The events method will assign events to the Tabulator object from the dataview object.
@param {Object} dataview The tabulator object
*/
// TODO The dataview.events property must be documented. Some sample configuration should be shown.
function events(dataview) {
  if (typeof dataview.events !== 'object') return;

  Object.entries(dataview.events).forEach((event) => {
    // Get event method from tabulator utils.
    if (
      typeof mapp.ui.utils.tabulator[event[1].util || event[1]] === 'function'
    ) {
      dataview.Tabulator.on(
        event[0],
        mapp.ui.utils.tabulator[event[1].util || event[1]](dataview, event[1])
      );
      return;
    }

    // Shortcircuit if events object value is not a function.
    if (typeof event[1] !== 'function') return;

    // Key is event name. Value is the event function.
    dataview.Tabulator.on(event[0], event[1]);
  });
}

/**
@function setData
@description
The setData method will set the data for the Tabulator object from the dataview object.
@param {Array} data The data array to be set in the Tabulator object.
*/
function setData(data) {
  const state = this.Tabulator ? tableState.get(this.Tabulator) : undefined;

  if (state?.destroyed) return;

  if (state && !state.built) {
    state.pendingData = data;
    state.hasPending = true;
    return;
  }

  const saves = getSaveState(this);

  // The data must not discard edits. The data will be requested again once the edits have been saved.
  if (
    !saves.clearing &&
    this.query &&
    hasDefaultSave(this) &&
    isTableEditing(this)
  ) {
    saves.stale = true;
    return;
  }

  // The display flag is not updated when a tab is shown again.
  const hidden = this.display === false && !this.tab;

  if (hidden) {
    // The data must be set but the target must not be shown.
  } else if (this.noDataMask && !data) {
    this.noDataMask =
      typeof this.noDataMask === 'string' ? this.noDataMask : 'No Data';

    // Remove display from target
    this.target.style.display = 'none';

    // Create this.mask if undefined.
    this.mask ??= mapp.utils.html
      .node`<div class='dataview-mask'>${this.noDataMask}`;

    // Append this.mask to the target parent.
    this.target.parentElement?.append(this.mask);
  } else {
    // Remove this.mask from dom.
    this.mask?.remove();

    // Set dataview target to display as block.
    this.target.style.display = 'block';
  }

  // Set data as empty array if nullish.
  data ??= [];

  // Make an array of data if not already an array.
  data &&= Array.isArray(data) ? data : [data];

  saves.stale = false;
  saves.edits = [];

  // Set data to the tabulator object
  this.Tabulator.setData(data);

  // The edited cells have been replaced.
  updateSaveButton(this);

  this.data = data;

  // Execute setDataCallback method if defined as function.
  typeof this.setDataCallback === 'function' && this.setDataCallback(this);
}

/** 
@function columns 
@description
The columns method will assign custom column methods to the Tabulator object from the dataview object.
*/
// TODO provide sample configuration, test cases, and documentation for the table.columns property.
function columns(_this) {
  if (!Array.isArray(_this.table.columns)) {
    _this.table.columns = [];
    return;
  }

  // Check for custom column methods.
  _this.table.columns.forEach((col) => chkCol(col));

  function chkCol(col) {
    // Column is an array of sub columns.
    if (Array.isArray(col.columns)) {
      col.columns.forEach((col) => chkCol(col));
      return;
    }

    // Check for custom headerFilter matched in the ui utils.
    if (Object.hasOwn(mapp.ui.utils.tabulator.headerFilter, col.headerFilter)) {
      // Assign custom headerFilter from ui utils.
      col.headerFilter =
        mapp.ui.utils.tabulator.headerFilter[col.headerFilter](_this);
    }

    // Check for custom formatter in the ui utils.
    if (Object.hasOwn(mapp.ui.utils.tabulator.formatter, col.formatter)) {
      // Assign custom formatter from ui utils.
      col.formatter = mapp.ui.utils.tabulator.formatter[col.formatter](_this);
    }

    // Check for custom style method in the ui utils.
    if (typeof col.styleParams === 'object') {
      // Assign custom style method from ui utils.
      col.style = mapp.ui.utils.tabulator.styleParams;
    }

    // Assign custom editor from ui utils
    if (Object.hasOwn(mapp.ui.utils.tabulator.editor, col.editor)) {
      const mappedType = _this.save_map?.[col.title]?.type;
      const editorName = Object.hasOwn(
        mapp.ui.utils.tabulator.editor,
        mappedType
      )
        ? mappedType
        : col.editor;
      col.editor = mapp.ui.utils.tabulator.editor[editorName](_this);
    }
  }
}

/**
@function like 
@description
The like method will return a headerFilter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the headerFilter, that will filter the data based on the input value.
*/
function like(_this) {
  return (cell, onRendered, success, cancel, headerFilterParams) => {
    const field = cell.getColumn().getField();

    function likeFilter(e) {
      // Set layer filter when layerFilter is true and headerFilterParams.layerFilter is true.
      if (headerFilterParams.layerFilter && _this.layerFilter) {
        if (e.target.value.length) {
          // Set filter
          _this.layer.filter.current[field] = {
            [headerFilterParams.type || 'like']: e.target.value,
          };
        } else {
          // Remove filter
          delete _this.layer.filter.current[field];
        }

        // Reload layer.
        _this.layer.reload();

        // Reload table.
        _this.update();

        return;
      }

      // Get filter for that field if exists
      const likeFilter = _this.Tabulator.getFilters().find(
        (f) => f.field === field && f.type == 'like'
      );

      // Remove existing like filter
      if (likeFilter) {
        _this.Tabulator.removeFilter(...Object.values(likeFilter));

        // Remove layer filter
        headerFilterParams.layerFilter &&
          delete _this.layer.filter.current[field];
      }

      const filters = _this.Tabulator.getFilters();

      if (e.target.value.length) {
        // add like filter to existing filters.
        filters.push({ field: field, type: 'like', value: e.target.value });
        // apply filters to table.
        _this.Tabulator.setFilter(filters);
      }
    }

    return mapp.utils.html.node`<span>
        <input
          data-id='tabulator-filter-like'
          type='text'
          placeholder=${mapp.dictionary.layer_filter_header}
          oninput=${likeFilter}
          onblur=${likeFilter}>`;
  };
}

/**
@function numeric
@description
The numeric method will return a headerFilter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the headerFilter, that will filter the data based on the input value.
*/
function numeric(_this) {
  return (cell, onRendered, success, cancel, headerFilterParams) => {
    // Select the field
    const field = cell.getColumn().getField();

    // Create the minimum input element.
    const inputMin = mapp.utils.html`
    <input
      data-id='tabulator-filter-greater-than'
      style='text-align:end'
      type='text' 
      placeholder=${mapp.dictionary.layer_filter_greater_than}
      oninput=${(e) => NumericEvent(e, 'min', _this)}>`;

    // Create the maximum input element.
    const inputMax = mapp.utils.html`
    <input
      data-id='tabulator-filter-less-than'
      style='text-align:end'
      type='text' 
      placeholder=${mapp.dictionary.layer_filter_less_than}
      oninput=${(e) => NumericEvent(e, 'max', _this)}>`;

    // Function to filter the data.
    function NumericEvent(e, type, _this) {
      // If type is min, use >= filter, else use <= filter.
      const filterType = type === 'min' ? '>=' : '<=';
      const filterCurrent = type === 'min' ? 'gte' : 'lte';
      // Get filter for that field if exists
      const filter = _this.Tabulator.getFilters().find(
        (f) => f.field === field && f.type == `${filterType}`
      );

      // Remove existing filter bound if found
      if (filter) {
        _this.Tabulator.removeFilter(filter.field, filter.type, filter.value);
      }

      // Remove only the affected bound from the layer filter
      if (
        headerFilterParams?.layerFilter &&
        _this.layerFilter &&
        _this.layer?.filter?.current?.[field]
      ) {
        delete _this.layer.filter.current[field][filterCurrent];
        if (!Object.keys(_this.layer.filter.current[field]).length) {
          delete _this.layer.filter.current[field];
        }
      }

      // Add filter for valid finite target value (including zero).
      const rawValue = e.target.value.trim();
      const val = rawValue === '' ? NaN : Number(rawValue);
      if (Number.isFinite(val)) {
        _this.Tabulator.addFilter(field, `${filterType}`, val);

        // Set layer filter when layerFilter is true and headerFilterParams.layerFilter is true.
        if (headerFilterParams?.layerFilter && _this.layerFilter) {
          // Assign the filter bound to the layer filter.
          _this.layer.filter.current[field] = Object.assign(
            _this.layer.filter.current[field] || {},
            { [filterCurrent]: val }
          );
        }
      }

      // Reload the layer and update the table when layer-linked.
      if (headerFilterParams?.layerFilter && _this.layerFilter) {
        _this.layer.reload();
        _this.update();
      }
    }

    // flex container must be encapsulated since tabulator will strip attribute from most senior item returned.
    return mapp.utils.html.node`
        <div><div style='display:flex;'>${inputMin}${inputMax}`;
  };
}

/**
@function dateFilter
@description
The dateFilter method will return a headerFilter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the headerFilter, that will filter the data based on the input value.
*/
function dateFilter(_this) {
  return (cell, onRendered, success, cancel, headerFilterParams) => {
    // Select the field
    const field = cell.getColumn().getField();

    // Create the minimum input element.

    const inputMin = mapp.utils.html`
      <input
        data-id='tabulator-filter-date-min'
        type='date'
        onchange=${(e) => DateEvent(e, 'min')}>`;

    // Create the maximum input element.
    const inputMax = mapp.utils.html`
  <input
    data-id='tabulator-filter-date-max'
    type='date'
    onchange=${(e) => DateEvent(e, 'max')}>`;

    function DateEvent(e, type) {
      const val = e.target.value
        ? new Date(e.target.value).getTime() / 1000
        : NaN;

      // If type is min, use >= filter, else use <= filter.
      const filterType = type === 'min' ? '>=' : '<=';
      const filterCurrent = type === 'min' ? 'gte' : 'lte';

      // Get filter for that field if exists
      const filter = _this.Tabulator.getFilters().find(
        (f) => f.field === field && f.type == filterType
      );

      // Remove existing filter bound
      if (filter) {
        _this.Tabulator.removeFilter(filter.field, filter.type, filter.value);
      }

      // Remove only the affected bound from the layer filter
      if (
        headerFilterParams?.layerFilter &&
        _this.layerFilter &&
        _this.layer?.filter?.current?.[field]
      ) {
        delete _this.layer.filter.current[field][filterCurrent];
        if (!Object.keys(_this.layer.filter.current[field]).length) {
          delete _this.layer.filter.current[field];
        }
      }

      // Add filter for valid finite target value (including epoch 0).
      if (Number.isFinite(val)) {
        _this.Tabulator.addFilter(field, filterType, val);

        // Set layer filter when layerFilter is true and headerFilterParams.layerFilter is true.
        if (headerFilterParams?.layerFilter && _this.layerFilter) {
          _this.layer.filter.current[field] = Object.assign(
            _this.layer.filter.current[field] || {},
            { [filterCurrent]: val }
          );
        }
      }

      if (headerFilterParams?.layerFilter && _this.layerFilter) {
        _this.layer.reload();
        _this.update();
      }
    }

    // flex container must be encapsulated since tabulator will strip attribute from most senior item returned.
    return mapp.utils.html.node`
        <div><div class='header-filter-date'>${inputMin}${inputMax}`;
  };
}

/**  
@function set
@description
The set method will return a headerFilter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the headerFilter, that will filter the data based on the dropdowns selected.
*/
function set(dataview) {
  return (cell, onRendered, success, cancel, headerFilterParams) => {
    // Make 'in' the default type for set headerfilter
    headerFilterParams.type ??= 'in';

    const field = cell.getColumn().getField();

    // Create dropdown for render.
    const dropdown = mapp.utils.html.node`<div class='ul-parent'>`;

    if (!headerFilterParams.options) {
      //  Check if the dataview.layer.tableCurrent is not null
      if (dataview.layer.tableCurrent() !== null) {
        // Query distinct field values.
        mapp.utils
          .xhr(
            `${dataview.layer.mapview.host}/api/query?` +
              mapp.utils.paramString({
                template: 'distinct_values',
                layer: dataview.layer.key,
                locale: dataview.layer.mapview.locale.key,
                dbs: dataview.layer.dbs,
                table: dataview.layer.tableCurrent(),
                field,
              })
          )
          .then((response) => {
            if (response) {
              // If response is not an array, make it an array.
              if (!Array.isArray(response)) response = [response];

              // Render dropdown with distinct values from response.
              mapp.utils.render(
                dropdown,
                mapp.ui.elements.dropdown({
                  multi: true,
                  placeholder:
                    headerFilterParams.placeholder ||
                    `${mapp.dictionary.layer_filter_set_filter}`,
                  entries: response.map((row) => ({
                    title: row[field],
                    option: row[field],
                    //selected: chkSet.has(val)
                  })),
                  callback,
                })
              );
            } else {
              response = [{ field: mapp.dictionary.no_options_available }];

              mapp.utils.render(
                dropdown,
                mapp.ui.elements.dropdown({
                  multi: true,
                  placeholder:
                    headerFilterParams.placeholder ||
                    `${mapp.dictionary.layer_filter_set_filter}`,
                  entries: response.map((row) => ({
                    title: mapp.dictionary.no_options_available,
                    option: mapp.dictionary.no_options_available,
                    selected: false,
                    //selected: chkSet.has(val)
                  })),
                })
              );
            }
          });

        return dropdown;
      }
    } else if (Array.isArray(headerFilterParams.options)) {
      mapp.utils.render(
        dropdown,
        mapp.ui.elements.dropdown({
          multi: true,
          placeholder:
            headerFilterParams.placeholder ||
            `${mapp.dictionary.layer_filter_set_filter}`,
          entries: headerFilterParams.options.map((option) => ({
            title: option,
            option: option,
            //selected: chkSet.has(val)
          })),
          callback,
        })
      );
    }

    return dropdown;

    async function callback(e, options) {
      // Set layer filter when layerFilter is true and headerFilterParams.layerFilter is true.
      if (headerFilterParams.layerFilter && dataview.layerFilter) {
        // Create current filter for the layer.
        (options.length &&
          Object.assign(dataview.layer.filter.current, {
            [field]: { [headerFilterParams.type]: options },
          })) ||
          // Delete current filter for field if options is falsy.
          delete dataview.layer.filter.current[field];

        dataview.layer.reload();
        dataview.update();

        return;
      }

      // Get filter for that field if exists
      const filter = dataview.Tabulator.getFilters().find(
        (f) => f.field === field
      );

      // Remove existing filter
      if (filter) {
        dataview.Tabulator.removeFilter(...Object.values(filter));

        // Remove layer filter
        headerFilterParams.layerFilter &&
          delete dataview.layer.filter.current[field];
      }

      options.length && dataview.Tabulator.addFilter(field, 'in', options);
    }
  };
}

function findColumn(columns, field) {
  if (!Array.isArray(columns)) return;
  for (const col of columns) {
    if (col.field === field) return col;
    if (Array.isArray(col.columns)) {
      const nested = findColumn(col.columns, field);
      if (nested) return nested;
    }
  }
}

function getSaveButton(_this) {
  if (_this.toolbar?.save_edits?.btn) {
    return _this.toolbar.save_edits.btn;
  }

  const saveId = _this.toolbar?.save_edits?.save_id;
  if (saveId) {
    const byId = document.getElementById(saveId);
    if (byId) return byId;
  }

  return _this.target?.parentElement?.querySelector(
    '[data-id=tabulator-save-editor]'
  );
}

// The value is assigned to nested objects for a field with separators.
function fieldValue(table, rowData, field) {
  const separator = table.options?.nestedFieldSeparator;
  if (!separator || !field.includes(separator)) return rowData[field];
  return field
    .split(separator)
    .reduce((value, key) => value?.[key], rowData);
}

// The data of a row, and of its children in a tree.
function addRowData(rows, table, rowData) {
  rows.add(rowData);
  const children =
    table.options?.dataTree && rowData[table.options.dataTreeChildField];

  // A single child does not need to be in an array.
  for (const child of children ? [children].flat() : []) {
    if (typeof child === 'object' && child) addRowData(rows, table, child);
  }
  return rows;
}

// The value is read after the editor has been closed since it may be modified by a mutator or an event.
function recordEdit(_this, commit) {
  const { baseline, cell, field, rowData } = commit;

  // A custom method is responsible for the edits of its table. The cell has been marked, and may have been saved already.
  if (!hasDefaultSave(_this)) return;

  const saves = getSaveState(_this);
  const value = fieldValue(_this.Tabulator, rowData, field);

  let edit = saves.edits.find(
    (edit) => edit.rowData === rowData && edit.field === field
  );

  if (!edit) {
    edit = { baseline, field, rowData };
    saves.edits.push(edit);
  }

  Object.assign(edit, { cell, commit, value });

  // The value of a cell may be recorded repeatedly for a commit.
  commit.baseline = edit.baseline;

  // The value has been changed back. A value which is being saved must be saved again.
  const unchanged = value === edit.baseline && !saves.submitted.has(edit);
  if (unchanged) removeEdit(saves, edit);
  else cell.getElement()?.classList?.add('tabulator-edited');

  updateSaveButton(_this);
}

// The editor is closed once the value has been accepted. A column validator may change the value of a cell before.
function recordCommit(_this) {
  const { commit } = getSaveState(_this);
  if (!commit) return;
  if (commit.cell.getElement()?.classList?.contains('tabulator-editing')) return;
  recordEdit(_this, commit);
}

// The record will have another value. The original value must be saved if it is restored, regardless of an earlier save which is still pending.
function rejectEdit(saves, edit) {
  edit.baseline = undefined;
  edit.rejected = (edit.rejected ?? 0) + 1;
  saves.submitted.delete(edit);
}

function removeEdit(saves, edit) {
  saves.edits = saves.edits.filter((item) => item !== edit);

  // The element is removed if the row has been rendered again.
  const element = edit.cell.getElement();
  if (!element) return;
  element.classList.remove('tabulator-edited');
  edit.cell.clearEdited();
}

// The state of a cell as the editor is opened. There is no row if the editor is used as header filter.
function openEdit(cell) {
  return {
    baseline: cell.getValue(),
    cell,
    field: cell.getColumn().getField(),
    rowData: cell.getRow?.()?.getData?.(),
  };
}

// Returns true unless the value has been rejected by a column validator.
function commitEdit(_this, edit, value, success) {
  if (!edit.rowData) return success(value) === true;

  const saves = getSaveState(_this);
  saves.commit = edit;

  // The edit may be saved by an event of the column.
  const saveBtn = getSaveButton(_this);
  if (saveBtn) saveBtn.disabled = false;

  // A custom method may find the edits by their class.
  const { classList } = edit.cell.getElement();
  const mark =
    !hasDefaultSave(_this) && !classList.contains('tabulator-edited');
  if (mark) classList.add('tabulator-edited');

  try {
    if (success(value) !== true) {
      if (mark) classList.remove('tabulator-edited');
      return false;
    }
    recordEdit(_this, edit);
  } finally {
    saves.commit = undefined;
    updateSaveButton(_this);
  }

  refreshStale(_this);
  return true;
}

// The row data is the same object if a row is rendered again.
function getEdits(_this) {
  const saves = getSaveState(_this);
  const table = _this.Tabulator;

  if (!table || tableState.get(table)?.destroyed) return [];
  if (!saves.edits.length) return saves.edits;

  const rows = new Set();
  table.getRows().forEach((row) => addRowData(rows, table, row.getData()));

  const fields = new Set(table.getColumns().map((col) => col.getField()));

  saves.edits = saves.edits.filter(
    ({ field, rowData }) => rows.has(rowData) && fields.has(field)
  );

  return saves.edits;
}

function hasTableEdits(_this) {
  return Boolean(getEdits(_this).length);
}

// The editors of Tabulator are not saved.
function isTableEditing(_this) {
  return Boolean(
    getSaveState(_this).commit ||
      hasTableEdits(_this) ||
      _this.Tabulator?.element?.querySelector(
        '.tabulator-editing [data-id^=tabulator-edit-]'
      )
  );
}

// Returns the edits whose current value is not already being saved.
function getUnsavedEdits(_this) {
  const { submitted } = getSaveState(_this);

  return getEdits(_this).filter(
    (edit) => !submitted.has(edit) || !isSubmitted(submitted.get(edit), edit)
  );
}

// The value sent may have been changed by a script after the commit.
function isSubmitted({ commit, committed, value }, edit) {
  return (
    value === edit.value ||
    (commit === edit.commit && committed === edit.value)
  );
}

function updateSaveButton(_this) {
  if (!hasDefaultSave(_this)) return;
  getSaveButton(_this).disabled = !getUnsavedEdits(_this).length;
}

// Data which was not set because of an edit is requested again once there are no more edits.
function refreshStale(_this) {
  const saves = getSaveState(_this);
  if (saves.stale && !isTableEditing(_this)) refresh(_this);
}

// Edits are not discarded by the data from this update.
function refresh(_this, update = _this.update) {
  if (typeof update !== 'function') return;

  // The deferred data is requested with this update.
  getSaveState(_this).stale = false;

  return update.call(_this);
}

// The formatters which show a number in the format of a locale.
const localeFormatters = new WeakSet();

function hasDecimalComma(col) {
  if (!localeFormatters.has(col?.formatter)) return false;

  return (1.5)
    .toLocaleString(col.formatterParams?.locale || navigator.language)
    .includes(',');
}

// Returns undefined if the text is not a number, or may have a thousands separator.
function parseDecimalComma(text) {
  text = text.trim();

  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)(e[+-]?\d+)?$/i.test(text)) return;
  if (/^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(text)) return;

  const number = Number(text.replace(',', '.'));

  // A number which is too large would be stored as null.
  if (Number.isFinite(number)) return number;
}

/**
@function inputEditor
@description
The inputEditor method returns a cell editor with an input element. The edited value is committed on change, blur, or enter. The edit is cancelled with the escape key, or if the value has not changed.
@param {Object} _this The tabulator object
@param {String} type The type of the input element, 'number' or 'text'.
@returns {Function} The cell editor method.
*/
function inputEditor(_this, type) {
  return (cell, onRendered, success, cancel) => {
    const field = cell.getColumn().getField();
    const entry = findColumn(_this.table?.columns, field);
    const saveBtn = getSaveButton(_this);

    const cellStyle = cell.getElement().style;
    const useCellStyle = `height:${cellStyle.height};text-align:${
      entry?.hozAlign || 'start'
    }`;

    // A native number input drops the decimal comma without notice.
    const decimalComma = type === 'number' && hasDecimalComma(entry);

    const edit = openEdit(cell);

    let value = edit.baseline ?? '';

    if (decimalComma) {
      const number = Number.parseFloat(value);
      value = Number.isNaN(number) ? '' : String(number).replace('.', ',');
    }

    // The value of a native number input is empty while the input is not a number.
    const isInvalid = (el) =>
      el.validity.badInput ||
      (decimalComma &&
        el.value.trim() !== '' &&
        parseDecimalComma(el.value) === undefined);

    let finished = false;

    function close() {
      finished = true;
      cancel();
    }

    function commit(el) {
      if (finished || isInvalid(el)) return;

      if (el.value === initial) return close();

      let value = el.value;

      if (type === 'number') {
        if (value.trim() === '') value = null;
        else value = decimalComma ? parseDecimalComma(value) : Number(value);
      }

      // The editor is removed by the success method which may trigger a blur event.
      finished = true;

      // The editor remains open if the value is rejected by a column validator.
      finished = commitEdit(_this, edit, value, success);
    }

    const input = mapp.utils.html.node`
    <input
      data-id=${`tabulator-edit-${type}`}
      style=${useCellStyle}
      type=${decimalComma ? 'text' : type}
      inputmode=${decimalComma ? 'decimal' : null}
      step=${type === 'number' ? 'any' : null}
      placeholder=${mapp.dictionary.tabulator_type_to_edit}
      value=${value}
      onClick=${() =>
        !saveBtn &&
        console.warn(
          'Editor requires save_edits in the toolbar to save the data'
        )}
      onChange=${(e) => commit(e.target)}
      onBlur=${(e) =>
        !finished && isInvalid(e.target) ? close() : commit(e.target)}
      onKeyDown=${(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(e.target);
        } else if (e.key === 'Escape') {
          close();
        }
      }}>`;

    // A value which is not a number is not shown in a number input.
    const initial = input.value;

    onRendered(() => input.focus());

    return input;
  };
}

/**  
@function number
@description
The number method (cell editor) will return an input element for the Tabulator object on cell edit.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the cell editor, that will edit the cell value.
*/
function number(_this) {
  return inputEditor(_this, 'number');
}

/**  
@function text
@description
The text method (cell editor) will return an input element for the Tabulator object on cell edit.
@param {Object} _this The tabulator object
@returns {HTMLElement} An Input element for the cell editor, that will edit the cell value.
*/
function text(_this) {
  return inputEditor(_this, 'text');
}

/**
@function list
@description
The list method (cell editor) will return a dropdown element for the Tabulator object on cell edit.
This will allow the user to select a value from a list of options.
When changed, the cell value will be set to the selected option and the cell will be marked as edited.
The save button will be enabled if it is disabled.
@param {Object} _this The tabulator object
@returns {HTMLElement} A dropdown element for the cell editor, that will edit the cell value.
*/
function list(_this) {
  return (cell, onRendered, success, cancel, editorParams) => {
    const edit = openEdit(cell);
    const dropdown = mapp.utils.html.node`<div class='ul-parent'>
      ${mapp.ui.elements.dropdown({
        data_id: 'tabulator-edit-select',
        multi: false,
        placeholder:
          editorParams.placeholder || `${mapp.dictionary.select_placeholder}`,
        entries: editorParams.values.map((option) => ({
          title: option,
          option: option,
          selected: cell.getValue() === option,
        })),
        callback,
      })}`;

    // Re-render the dropdown on every click to avoid it disappearing
    onRendered?.(() => {
      // Ensure dropdown stays visible
      dropdown.style.display = 'block';

      // Focus on the dropdown if needed
      const selectElement = dropdown.querySelector('select');

      if (selectElement) {
        selectElement.focus();
      }
    });

    return dropdown;

    async function callback(e, selectedOption) {
      const value = selectedOption.option;

      if (value === cell.getValue()) return cancel();

      // Set the cell value to the selected option
      commitEdit(_this, edit, value, success);
    }
  };
}

/**
@function toLocaleString
@description
The toLocaleString method will return a formatter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {function} A formatter method that will format the cell value to a locale string.
*/
function toLocaleString(_this) {
  const formatter = (cell, formatterParams, onRendered) => {
    const val = parseFloat(cell.getValue());

    if (isNaN(val)) return;

    return val.toLocaleString(
      formatterParams?.locale || navigator.language,
      formatterParams?.options
    );
  };

  localeFormatters.add(formatter);

  return formatter;
}

/**  
@function date
@description
The date method will return a formatter method for the Tabulator object.
@param {Object} _this The tabulator object
@returns {function} A formatter method that will format the cell value to a date.
*/
function date(_this) {
  return (cell, formatterParams, onRendered) => {
    const val = parseInt(cell.getValue());

    if (isNaN(val)) return;

    const str = new Date(val * 1000).toLocaleString(
      formatterParams?.locale || navigator.language,
      formatterParams?.options
    );

    return str;
  };
}

/**
@function styleParams

@description
The styleParams function returns the cell value after applying styling based on the column styleParams object.

@param {Object} cell The Tabulator cell to be styled.
@param {Object} styleParams Params object for the cell styling.
*/
function styleParams(cell, styleParams) {
  const cellValue = cell.getValue();
  const style = styleParams.style;

  Object.keys(style).forEach((attribute) => {
    const attr_value = style[attribute];

    //Check if a graduated style is being used
    if (attr_value instanceof Array) {
      //If no graduated break is specified assume equal
      if (!styleParams.graduated_breaks) {
        console.warn(
          'Tabulator: graduated style specified with no `graduated_break`. `equal` is assumed'
        );
        styleParams.graduated_breaks = 'equal';
      }

      //Used for string comparisons
      let graduated_breaks = {
        equal: (value) => (attr_value) => value === attr_value.value,
      };

      //If the value of the attribute is a number use the below
      if (Number(attr_value[0].value)) {
        graduated_breaks = {
          less_than: (value) => (attr_value) => value <= attr_value.value,
          greater_than: (value) => (attr_value) => value >= attr_value.value,
          ...graduated_breaks,
        };
      }

      //Find index of the value in the categories array
      const index = attr_value.findIndex(
        graduated_breaks[styleParams.graduated_breaks](cellValue)
      );

      //Get the style specified at that index
      const cat = attr_value.at(index);

      Object.keys(cat.style).forEach((attribute) => {
        setAttribute(cell, attribute, cat.style);
      });
    } else {
      setAttribute(cell, attribute, style);
    }
  });

  return cellValue;
}

/**
@function select 
@description 
The select method will return a select method for the Tabulator object, defined using selectable: true and a RowClick event.
@params {Object} _this The tabulator object
@params {Object} params The params object for the select method.
@returns {function} A select method that will select a row in the table and zoom to the location if the params flag is set.
*/
function select(_this, params = {}) {
  return (e, row) => {
    // Get the row data
    const rowData = row.getData();

    const layer = _this.layer?.mapview.layers[params.layer] || _this.layer;

    // Return without a layer to select from.
    if (!layer) return;

    // Return without the layer qID in rowData.
    if (!rowData[layer.qID]) return;

    // Get the location using the layer and qID which will select the location in the location panel
    mapp.location
      .get({
        layer: layer,
        id: rowData[layer.qID],
      })

      // Zoom to the location if the params flag is set.
      .then((location) => {
        // Deselection will return the location as undefined.
        if (!location) return;

        params.zoomToLocation && location.flyTo();
      });

    // Remove selection colour on row element.
    row.deselect();
  };
}

/**
@function link

@description
The link formatter method returns a link tag containing the wysiwyg mask icon.
The url value can is taken from the cell value or can be defined as formatterParams.url
The formatterParams.fields array is parsed to look up field values in the dataRow as URL parameter for the href.

@param {Object} _this The tabulator object
@returns {function} The link formatter method.
*/
function link(_this) {
  return (cell, formatterParams, onRendered) => {
    const val = cell.getValue();

    if (!formatterParams.url) return;

    let href = val || formatterParams.url;

    const rowData = cell.getRow().getData();

    if (Array.isArray(formatterParams.fields)) {
      const fields = formatterParams.fields.map(
        (field) => `${field}=${rowData[field]}`
      );

      href += fields.join('&');
    }

    return `<a target='_blank' href=${href}><span class='material-symbols-outlined'>wysiwyg</span></a>`;
  };
}

/**
@function remove_row

@description
The remove_row returns a formatter method which resolves to a button element.

The remove_row button element will remove the row from the tabulator table on click.

The `formatterParams` object takes two properties when providing a query to remove the row from the database.:
- `query` The query to execute to remove the row from the database.
- `id` The id of the row to remove, this must be a field in the row data, and will use the SQL query `WHERE id = %{id}` to remove the row.
```json
{
  'title': 'Remove',
  'formatter': 'remove_row',
  'hozAlign': 'center',
  'formatterParams': {
    'query': 'remove_row',
    'id': 'id'
  }
}
```

You can also provide a custom `formatterParams.on_remove` callback function to execute when the row is removed.
This is used in the `query_features.js` plugin for example to remove the feature from the map and the `queryparams.ids` array. 
``` js
remove_row.formatterParams.on_remove = (row) => {

      // Get the row from the mapview layers array using the row layer key.
      const layer = dataview.mapview.layers[row.layer];

      // Ensure the IDs array exists and filter the row ID
      if (Array.isArray(layer.query_features.queryparams.ids)) {

        // Filter the row ID from the query_features queryparams.ids array.
        layer.query_features.queryparams.ids = layer.query_features.queryparams.ids.filter(id => String(id) !== String(row.id));
      }

      // Do something else...
    };

```

@param {Object} _this The tabulator object
@returns {function} The remove_row formatter method.
*/
function remove_row(_this) {
  return (cell, formatterParams, onRendered) => {
    // Create the button element
    const button = mapp.utils.html
      .node`<button title='Remove' class='no'><span class='material-symbols-outlined'>delete`;

    // Attach click event listener
    button.addEventListener('click', (e) => {
      // Prevent the row click event from being triggered
      e.stopPropagation();
      const row = cell.getRow();
      const rowData = row.getData();

      // Execute the on_remove callback if defined.
      if (typeof formatterParams.on_remove === 'function') {
        formatterParams.on_remove(rowData);
      }

      // if a query is defined, run that query to delete the data
      if (formatterParams.query) {
        mapp.utils
          .xhr(
            `${_this.host}/api/query?` +
              mapp.utils.paramString({
                template: formatterParams.query,
                id: rowData[formatterParams.id],
              })
          )
          .then((response) => {
            // The query must execute successfully before the row is removed.
            if (response instanceof Error) {
              console.error(response);
              return;
            }

            // Remove the row from the table
            row.delete();

            // Reload the layer
            _this?.layer.reload();
          });
      } else {
        // The deferred data is requested with the update.
        getSaveState(_this).stale = false;

        // Remove the row from the table
        row.delete();

        // Refresh the table
        _this.update();
      }
    });

    // Return the button element
    return button;
  };
}

/**
@function select_row

@description
The select_row formatter method returns a button element to select a row in the table and zoom to the location if the params flag is set. 
You can specify Material Icons icon name to the button by passing it in the formatterParams object, otherwise the default is touch_app, if formatterParams.zoomToLocation is true, the class will be search

@param {Object} _this The tabulator object
@property {Object} formatterParams The formatterParams object for the select_row method.
@property {Boolean} formatterParams.zoomToLocation The flag to zoom to the location when the row is selected. Default is false.
@returns {function} The select_row formatter method.
*/
function select_row(_this) {
  return (cell, formatterParams, onRendered) => {
    // You can pass your own icon name to the button by passing it in the formatterParams object
    // By default is touch_app, if formatterParams.zoomToLocation is true, the icon name will be search
    formatterParams.iconName ??= formatterParams.zoomToLocation
      ? 'search'
      : 'touch_app';

    // Create the button element
    const button = mapp.utils.html
      .node`<button title='Search'><span class='material-symbols-outlined'>${formatterParams.iconName}`;

    // Attach click event listener
    button.addEventListener('click', async (e) => {
      // Prevent the row click event from being triggered
      e.stopPropagation();
      // Get the row
      const row = cell.getRow();

      // Get the row data
      const rowData = row.getData();

      const layer =
        _this.layer?.mapview.layers[rowData.layer] ||
        _this.mapview?.layers[rowData.layer] ||
        _this.layer;

      // Return without a layer to select from.
      if (!layer) {
        console.warn(`No layer found for row data: ${JSON.stringify(rowData)}`);
        return;
      }

      // Return without the layer qID in rowData.
      if (!rowData[layer.qID]) {
        console.warn(
          `${layer.qID} not found in row data: ${JSON.stringify(rowData)}`
        );
        return;
      }

      // Assign potential custom getLocation to _ to avoid conflict with this.
      if (_this.mapview) {
        _this.mapview._interaction = _this.mapview.interaction;
        delete _this.mapview.interaction;
      }

      // Get the location using the layer and qID which will select the location in the location panel
      mapp.location
        .get({
          layer,
          id: rowData[layer.qID],
        })

        // Zoom to the location if the params flag is set.
        .then((location) => {
          // Deselection will return the location as undefined.
          if (!location) return;

          formatterParams.zoomToLocation && location.flyTo();
        });

      if (_this.mapview) {
        // Re-assign the interaction method.
        _this.mapview.interaction = _this.mapview._interaction;
        delete _this.mapview._interaction;
      }
    });

    // Return the button element
    return button;
  };
}

/**
@function download_csv

@description
The toolbar download_csv method returns a button element for the dataview toolbar.
The onclick method will trigger a csv file download from the dataview.
The native tabulator csv download will be triggered if defined as `download_csv: true`.
Defined as an object `download_csv: {}` the mapp.utils.csvDownload method will be executed with the dataview.data.

@param {Object} dataview The dataview object
@returns {HTMLElement} A button element for the dataview toolbar.
*/
function download_csv(dataview) {
  return mapp.utils.html`<button
    data-id='${dataview.title}-download-csv'
    class='flat'
    onclick=${() => {
      // The data array must have a length
      if (!dataview.data.length) return;

      // download_csv is an object with
      if (dataview.toolbar.download_csv instanceof Object) {
        mapp.utils.csvDownload(dataview.data, dataview.toolbar.download_csv);
        return;
      }

      // Use Tabulator download method
      dataview.Tabulator.download(
        'csv',
        `${dataview.title || dataview.label || 'table'}.csv`
      );
    }}>${mapp.dictionary.download_csv}`;
}

/**
@function download_json
@description
The download_json method returns a button element which will call the Tabulator.download() method requesting JSON as format.
The tabulator dataview must be provided as object argument.
The `dataview.title` will be used as default filename. In the save file dialog.
@param {Object} dataview The dataview object
@returns {HTMLElement} A button element to call the download json method.
*/
function download_json(dataview) {
  return mapp.utils.html`<button
    class='flat primary-colour'
    onclick=${() => {
      dataview.Tabulator.download('json', `${dataview.title || 'table'}.json`);
    }}>${mapp.dictionary.tabulator_export_json}`;
}

/**
@function queryparams

@description
The toolbar queryparams method returns a html element containing all the options for the query parameters and a apply button.
The onclick method on the apply button will re-run the query with the updated query parameters.
The callbacks on the options will update the query parameters when changed.
@param {Object} dataview The dataview object
@returns {HTMLElement} A div element containing the query parameters options and a apply button.
*/
function queryparams(dataview) {
  // Create a content array to store all the options for the query parameters
  const content = [];

  // Loop through the queryparams object
  for (const key in dataview.toolbar.queryparams) {
    // If type is numeric or integer, return a slider
    if (
      dataview.toolbar.queryparams[key].type === 'numeric' ||
      dataview.toolbar.queryparams[key].type === 'integer'
    ) {
      content.push(
        mapp.ui.elements.slider({
          data_id: `${dataview.title}-queryparams-slider`,
          label: dataview.toolbar.queryparams[key].label || key,
          min: dataview.toolbar.queryparams[key].min || 0,
          max: dataview.toolbar.queryparams[key].max || 100,
          val: dataview.queryparams[key],
          callback: (e) => {
            dataview.queryparams[key] = e;
          },
        })
      );
    }

    // If type is a dropdown, return a dropdown
    if (dataview.toolbar.queryparams[key].type === 'dropdown') {
      content.push(
        mapp.ui.elements.dropdown({
          data_id: `${dataview.title}-queryparams`,
          label: dataview.toolbar.queryparams[key].label || key,
          entries: dataview.toolbar.queryparams[key].options,
          // Use the current value or the first option if not set
          placeholder:
            dataview.toolbar.queryparams[dataview.queryparams[key]] ||
            dataview.toolbar.queryparams[key].options[0].title,
          callback: (e, entry) => {
            dataview.queryparams[key] = entry.option;
          },
        })
      );
    }
  }

  // Return a Apply button to apply the query parameters and re-run the query
  const applyBtn = mapp.utils.html.node`
    <button
      data-id='${dataview.title}-apply-queryparams'
      class='flat primary-colour'
      style='width:30%;'
      onclick=${() => {
        dataview.update();
      }}>${mapp.dictionary.apply}</button>`;

  return mapp.utils.html`
<div style='width: 65%;'>
<div style='display: flex; justify-content: space-between; align-items: center; width: 100%;'>
<b style='display: block; width: 100%;'>${
    dataview.toolbar.queryparams.description || ''
  }</b>
  ${content}
  ${applyBtn}
</div>
</div>
`;
}

/**
@function setAttribute
@description
The setAttribute method will set the style attribute of a cell element based on the attribute and style object.
@params {Object} cell The Tabulator cell to be styled.
@params {String} attribute The attribute to be styled.
@params {Object} style The style object to be applied to the cell.
@returns {HTMLElement} The cell element with the style attribute applied. 
*/
function setAttribute(cell, attribute, style) {
  //Map color to its opacity option
  const colorSettings = {
    backgroundColor: 'fillOpacity',
    color: 'textOpacity',
  };

  //Match the style attirbute to its opacity property
  const colorSetting = colorSettings[attribute];
  const colorSettingOpacity = style[colorSettings[attribute]];

  if (colorSetting && colorSettingOpacity) {
    //Convert opactiy to a hex value
    const hexOpacity = colorSettingOpacity
      ? Math.round(colorSettingOpacity * 255, 0)
          .toString(16)
          .toUpperCase()
      : '00';
    let color = style[attribute];

    // Standardise hex to 6-digit
    color = color.length === 5 ? color.substring(0, 4) : color;
    color =
      color.length === 4
        ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
        : color;

    //append opacity to the color
    cell.getElement().style[attribute] = `${color.substring(
      0,
      7
    )}${hexOpacity}`;
  }
  //Don't want to set fillOpacity as it is applied to the color
  else if (attribute !== 'fillOpacity') {
    cell.getElement().style[attribute] = style[attribute];
  }
}

/**
@function save_edits

@description
The save_edits method returns a button element which will call the a function save data to a database.

* ### Configuration
  - Passing a custom save query: 
  - Note that the query must be a module (.js) as it takes a body object. 
  - You can also pass custom query parameters in the save_edits object.
  - These will be added as parameters to the query, and are found from the dataview row data.
  ```json
     'save_edits': {
          'table': 'japan_model.jpn_ph_restrict_stores_candidates',
          'id': 'site_id',
          'query': 'jpn_site_update_store_candidates',
          'params': [
            'site_id',
            'store_code'
          ]
        }
  ```
  - Saving table edits to the same table as the layer
    - Simply specify save_edits:{}
  - Saving to a different table:
    - specify an id field and a table name in save_edits e.g.
      ```json
          save_edits:{
            'table': 'schema.name',
            'id': 'glx_id'
          }
      ```
    - The id field will also need to be in table columns
  - Saving Pivoted tables':
    - to save a pivoted table provide a `save_map` which describes how to map the fields back to the db e.g.
      ```json
          save_edits: {
            save_map:{
              'Nice Field Title':'field_in_table',
              ...
            }
            ...
          }
      ```
    - Pivotted tables can only be saved to the same table as is referenced in the layer.
  - Saving to a JSON field:
    - with in save_edits `save_json` should be supplied with a `field` and which `table_fields` in the table to save e.g.
      ```json
          save_edits: {
            ...
            save_json: {
              'field': 'json_field_in_table',
              'table_fields':['field_1','field_2']
            }
          }
      ```
  - Reloading layers after saving:
    - To reload layers after saving the data, specify the dependent layers in the save_edits object.
    - These can be layers on the mapview, or layers defined in an infoj entry.
      ```json
          save_edits: {
            ...
            dependents_layers: ['layer1','layer2']
          }
      ```
  - Custom Save Function:
    - within save edits `on_save` can be supplied to provide a custom save function. This is only possible in reports:
      ```js
          function saveFunction(){
            console.log('clicked')
          }

          table.toolbar.save_edits.on_save = saveFunction
      ```

@param {Object} dataview The dataview object
@returns {HTMLElement} A button element to call the save_edits method.
*/
function save_edits(_this) {
  const saveParams = _this.toolbar.save_edits;
  const saveTable = saveParams.table || _this.layer.table;

  //Check if `id` is supplied as the layer table is not being used.
  if (saveTable !== _this.layer.table && !saveParams.id) {
    console.warn(
      `Layer: ${_this.layer?.name}, Dataview: ${_this.label} should specify an ID field in save_edits object as the layer table is not being used`
    );
    return;
  }

  if ((saveParams.table || saveParams.id) && saveParams.save_map) {
    console.warn(
      `Layer: ${_this.layer?.name}, Dataview: ${_this.label} seems to be a pivot table (save_edits.save_map is specified), these may only be saved to the same table as the layer.`
    );
    return;
  }

  const save_on_click =
    typeof _this.toolbar.save_edits.on_save === 'function'
      ? _this.toolbar.save_edits.on_save
      : saveOnClick;

  // skip if no location id
  if (!_this.location?.id) return;

  _this.toolbar.save_edits.btn = mapp.utils.html.node`<button
    class='flat primary-colour'
    data-id='tabulator-save-editor'
    onclick=${(e) => save_on_click(e, _this)} disabled>
    ${mapp.dictionary.tabulator_save_edits}`;

  return _this.toolbar.save_edits.btn;
}

/** 
@function saveOnClick
@description
The saveOnClick method is called when the save button is clicked in the tabulator toolbar. 
The method will save the edited fields to the database.
@param {Event} e The click event
@param {Object} _this The dataview object
@property {Object} toolbar The toolbar object that contains the save_edits object.
@property {Object} toolbar.save_edits The save_edits object that contains the save parameters.
@property {Object} toolbar.save_edits.dependents_layers The dependent layers of the dataview, that should be reloaded after saving the data. These may be layers on the mapview, or layers defined in an infoj entry.
*/
async function saveOnClick(e, _this) {
  const saves = getSaveState(_this);
  const location = _this.location;
  const saveBtn = e?.target || getSaveButton(_this);

  // The remove method is deleted once a location has been removed.
  const removable = typeof location?.remove === 'function';
  const isCurrent = () =>
    _this.location === location && (!removable || Boolean(location.remove));

  // Disable the save button while saving
  if (saveBtn) saveBtn.disabled = true;

  // The save may be called by an event of the column which is being edited.
  recordCommit(_this);

  // The values must be read when the button is clicked. Later edits are not saved.
  const edits = getUnsavedEdits(_this);

  // Deactivate save button if nothing was edited
  if (!edits.length) return;

  const { requests, failedCount } = saveRequests(_this, edits);

  for (const { items } of requests) {
    items.forEach((item) => saves.submitted.set(item.edit, item));
  }

  // A later save must not overtake an earlier save of the same cell.
  const saving = saves.saving.then(() =>
    sendRequests(_this, { failedCount, isCurrent, requests, saveBtn })
  );

  saves.saving = saving.catch(() => {});

  return saving;
}

/**
@function saveRequests
@description
The saveRequests method creates the requests to save the values of edited table cells.

The location_update template permits a single key for each jsonb value. The json fields are saved with a request each if the default template is used. A custom query will receive all values of a record in a single request.

@param {Object} _this The dataview object
@param {Array} edits The recorded edits.
@returns {Object} The requests array, and the failedCount of edits which can not be saved.
*/
function saveRequests(_this, edits) {
  const saves = getSaveState(_this);
  const saveParams = _this.toolbar.save_edits;
  const saveTable = saveParams.table ?? _this.layer?.table;
  const baseQueryParams = saveParams.query_params || {};
  const template =
    baseQueryParams.template ?? saveParams.query ?? 'location_update';

  const baseLocationId = _this.location?.id ?? mapp.hooks?.current?.id;
  const useRowId =
    !saveParams.save_map &&
    (saveTable !== _this.layer?.table || Boolean(saveParams.id));

  // The value shown in the table is saved.
  const editItem = (edit, field) => ({
    commit: edit.commit,
    committed: edit.value,
    edit,
    field,
    rejected: edit.rejected,
    value: fieldValue(_this.Tabulator, edit.rowData, edit.field),
  });

  // Edits which can not be saved.
  let failedCount = 0;

  // Map<recordId, { id, values, rowData }>
  const records = new Map();

  function addValue(id, rowData, value) {
    if (id === undefined || id === null || id === '') {
      if (value.edit) failedCount++;
      return;
    }

    const key = String(id);
    if (!records.has(key)) records.set(key, { id: key, rowData, values: [] });
    const { values } = records.get(key);

    // Different values can not be saved for the same field of a record.
    if (
      value.edit &&
      values.some(
        (item) => item.field === value.field && item.value !== value.value
      )
    ) {
      failedCount++;
      rejectEdit(saves, value.edit);
      return;
    }

    values.push(value);
  }

  if (saveParams.save_map) {
    // The value column for rows which have not been edited.
    const valueField = edits[0].field;

    const editedFields = new Set();

    for (const edit of edits) {
      const field = mappedField(saveParams.save_map, edit.rowData);

      if (!field) {
        failedCount++;
        continue;
      }

      editedFields.add(field);
      addValue(baseLocationId, null, editItem(edit, field));
    }

    // A custom query receives the values of all mapped rows.
    const rows =
      template === 'location_update' ? [] : _this.Tabulator.getRows();

    for (const row of rows) {
      const rowData = row.getData();
      const field = mappedField(saveParams.save_map, rowData);

      if (!field || editedFields.has(field)) continue;

      const value = fieldValue(_this.Tabulator, rowData, valueField);
      if (value === undefined) continue;

      addValue(baseLocationId, null, { field, value });
    }
  } else {
    const idField =
      findColumn(_this.table?.columns, saveParams.id)?.field || saveParams.id;

    for (const edit of edits) {
      const { field, rowData } = edit;
      const id = useRowId
        ? fieldValue(_this.Tabulator, rowData, idField)
        : baseLocationId;

      addValue(id, rowData, editItem(edit, field));
    }
  }

  const localeKey =
    _this.layer?.mapview?.locale?.key ?? mapp.hooks?.current?.locale;
  const layerKey =
    _this.layer?.params?.layer_template ??
    _this.layer?.key ??
    mapp.hooks?.current?.layer;
  const host = _this.host || mapp.host;

  const requests = [];
  for (const record of records.values()) {
    const requestQueryParams = {
      locale: localeKey,
      layer: layerKey,
      table: saveTable,
      ...baseQueryParams,
      template,
    };

    if (Array.isArray(saveParams.params)) {
      const idField = saveParams.id;
      const sourceRow =
        record.rowData ||
        (idField && Array.isArray(_this.data)
          ? _this.data.find((row) => String(row?.[idField]) === record.id)
          : undefined);

      saveParams.params.forEach((param) => {
        if (sourceRow && Object.hasOwn(sourceRow, param)) {
          requestQueryParams[param] = sourceRow[param];
        }
      });
    }

    requestQueryParams.id = record.id;

    const url = `${host}/api/query?${mapp.utils.paramString(requestQueryParams)}`;

    const bodies =
      template === 'location_update'
        ? defaultBodies(_this, record.values)
        : [customBody(saveParams, record.values)];

    for (const { body, values } of bodies) {
      requests.push({
        body: JSON.stringify(body),
        items: values.filter(({ edit }) => edit),
        url,
      });
    }
  }

  return { failedCount, requests };
}

function mappedField(save_map, rowData) {
  // The first property of a pivoted row is the row header.
  const header = Object.values(rowData)[0];

  if (!Object.hasOwn(save_map, header)) return;

  const mapped = save_map[header];

  return typeof mapped === 'string' ? mapped : mapped?.field;
}

// The body for a custom query has the values for all fields.
function customBody(saveParams, values) {
  const body = {};
  const json = saveParams.save_json;

  // The jsonb value of a pivoted table includes the fields which are not json fields.
  const target = saveParams.save_map && json ? {} : body;

  for (const { field, value } of values) {
    if (!json?.table_fields?.includes(field)) {
      target[field] = value;
    } else if (saveParams.save_map) {
      target[json.field] ??= {};
      target[json.field][field] = value;
    } else {
      target[json.field] ??= { jsonb: { [json.field]: {} } };
      target[json.field].jsonb[json.field][field] = value;
    }
  }

  return { body: target === body ? body : { [json.field]: { jsonb: target } }, values };
}

// The location_update template requires a request for each json field.
function defaultBodies(_this, values) {
  const json = _this.toolbar.save_edits.save_json;
  const isJson = ({ field }) => json?.table_fields?.includes(field);

  const plain = values.filter((value) => !isJson(value));

  const bodies = [];

  if (plain.length) {
    bodies.push({
      body: Object.fromEntries(plain.map(({ field, value }) => [field, value])),
      values: plain,
    });
  }

  // Equal values for the same field of a record are saved once.
  const jsonFields = new Map();
  for (const item of values.filter(isJson)) {
    if (!jsonFields.has(item.field)) jsonFields.set(item.field, []);
    jsonFields.get(item.field).push(item);
  }

  for (const [field, items] of jsonFields) {
    // The body key must be the field of the editable jsonb entry.
    const entry = _this.layer?.infoj?.find(
      (entry) =>
        entry.edit &&
        !entry.query &&
        typeof entry.field === 'string' &&
        entry.jsonb_field === json.field &&
        entry.jsonb_key === field
    );

    bodies.push({
      body: {
        [entry?.field ?? json.field]: {
          jsonb: { [json.field]: { [field]: items[0].value } },
        },
      },
      values: items,
    });
  }

  return bodies;
}

async function sendRequests(
  _this,
  { failedCount, isCurrent, requests, saveBtn }
) {
  const saves = getSaveState(_this);

  const results = await Promise.all(
    requests.map(async (req) => {
      try {
        const response = await mapp.utils.xhr({
          method: 'POST',
          url: req.url,
          body: req.body,
        });

        if (response instanceof Error) {
          return { req, ok: false, error: response };
        }

        return { req, ok: true, response };
      } catch (error) {
        return { req, ok: false, error };
      }
    })
  );

  // A row may have been removed, or the data replaced while saving.
  const edits = new Set(getEdits(_this));

  for (const { error, ok, req } of results) {
    for (const item of req.items) {
      const { edit, value } = item;

      // The value has been overwritten by another edit of the same record.
      if (ok && item.rejected === edit.rejected) edit.baseline = value;

      // The cell has been submitted again by a later save.
      if (saves.submitted.get(edit) !== item) continue;
      saves.submitted.delete(edit);

      // The cell may have been edited again while saving.
      if (!ok || !edits.has(edit) || !isSubmitted(item, edit)) continue;
      removeEdit(saves, edit);
    }

    if (!ok) {
      failedCount += 1;
      console.error(error);
    }
  }

  if (saveBtn) saveBtn.disabled = !getUnsavedEdits(_this).length;

  // The reload may fail. The layer must be reloaded again when the location is closed.
  if (_this.location && isCurrent() && results.some((result) => result.ok)) {
    _this.location.layerStale = true;
  }

  if (failedCount > 0) {
    mapp.ui.elements.alert({ text: mapp.dictionary.location_update_failed });

    if (results.some((result) => result.ok)) {
      // The layer must show the records which have been saved.
      _this.layer?.reload?.();

      // A pending update may be older than the saved records. The table is updated once there are no more edits.
      if (isCurrent()) {
        saves.stale = true;
        refreshStale(_this);
      }
    }
    return;
  }

  typeof _this.layer?.reload === 'function' && _this.layer.reload();

  // The location has been closed, or replaced while saving.
  const current = isCurrent();

  const view = current && _this.location?.view;
  const { update } = _this;
  let refreshed = false;

  if (view) {
    // The location view may update the dataview.
    const guardedUpdate = () => {
      refreshed = true;
      return refresh(_this, update);
    };

    if (update) _this.update = guardedUpdate;

    // The table does not need to be created or checked again by the location view.
    const flags = {};
    for (const key of ['dynamic', 'queryCheck']) {
      if (!_this[key]) continue;
      flags[key] = _this[key];
      _this[key] = false;
    }

    try {
      view.dispatchEvent(new Event('updateInfo'));
    } finally {
      if (_this.update === guardedUpdate) _this.update = update;
      Object.assign(_this, flags);
    }
  }

  if (Array.isArray(_this.toolbar.save_edits.dependents_layers)) {
    _this.toolbar.save_edits.dependents_layers.forEach((layer) => {
      const mapview_layer = _this.layer?.mapview?.layers?.[layer];

      if (mapview_layer) {
        mapview_layer.reload();
        return;
      }

      // It may be an infoj layer
      const infoj_layer = _this.layer?.infoj?.find(
        (entry) => entry.key === layer
      );

      // Return without a layer to reload.
      if (!infoj_layer || !current) return;

      // Add the mapview to the infoj layer
      infoj_layer.mapview = _this.layer.mapview;

      // Ensure display true.
      infoj_layer.display = true;

      // Add the location to the infoj layer
      infoj_layer.location = _this.location;

      if (
        _this.layer.mapview.Map.getLayers().getArray().includes(infoj_layer.L)
      ) {
        // Remove the layer from the map
        _this.layer.mapview.Map.removeLayer(infoj_layer.L);
      }

      // If features are present, clear them and reload the layer
      if (infoj_layer.features) {
        delete infoj_layer.features;
      }

      // Rebuild the infoj location entry
      mapp.ui.locations.entries[infoj_layer.type](infoj_layer);

      // This is not good practice, we should remove it asap
      console.warn(
        `Reloading infoj layer: ${infoj_layer.key}. This method is deprecated in v4.12+.`
      );
    });
  }

  if (!current || refreshed) return;

  // The update would replace a cell which has been edited while saving.
  if (hasTableEdits(_this)) saves.stale = true;
  else refresh(_this);
}

/**
@function clear_table

@description
The clear_table method returns a button element for the tabulator dataview toolbar.

The table will be cleared and an existing tab will be removed the tabview.

@param {Object} dataview
@returns {Object} Toolbar button
*/
function clear_table(dataview) {
  return mapp.utils.html`<button class='flat primary-colour'
    onclick=${() => {
      // Clear edits and data. The table is kept for a tab which is shown again.
      const saves = getSaveState(dataview);
      saves.clearing = true;
      try {
        dataview.setData?.([]);
      } finally {
        saves.clearing = false;
      }
      dataview.data = [];

      // If a function is defined in the toolbar, execute it.
      if (typeof dataview.toolbar.clear_table === 'function') {
        dataview.toolbar.clear_table();
      }

      // Remove tab.
      dataview.remove();
    }}>${mapp.dictionary.tabulator_clear_all}`;
}

/**
@function clear_table_filters
@description
The clear_table_filters method returns a button element which will call the Tabulator.clearFilter() method on dataview provided as argument.

@param {Object} dataview The dataview object
@returns {HTMLElement} A button element to call the clearFilter method.
*/
function clear_table_filters(dataview) {
  return mapp.utils.html`<button
    class='flat primary-colour'
    onclick=${() => {
      dataview.Tabulator.clearFilter(true);
    }}>${mapp.dictionary.tabulator_clear_filter}`;
}

/**
@function viewport
@description
The viewport method returns a button element which will toggle the boolean dataview.viewport flag.
The viewport of an associated dataview.mapview will be provided as param for requests to the dataview query.
Data returned from a query with the ${viewport} parameter should be limited to records where the geometry field intersects the viewport.
@param {Object} dataview The dataview object
@returns {HTMLElement} A button element to toggle the dataview.viewport value.
*/
function viewport(dataview) {
  const classList = ['flat', dataview.viewport ? 'active' : ''].join(' ');

  return mapp.utils.html`<button
    class=${classList}
    onclick=${(e) => {
      const toggle = e.target.classList.toggle('active');
      dataview.viewport = toggle;
      dataview.update();
    }}>${mapp.dictionary.tabulator_viewport}`;
}

/**
@function layerfilter
@description
The layerfilter method returns a button element which will toggle the boolean dataview.layerfilter flag.
The `layer.filter.current` will provided as parameter for the dataview query template.
@param {Object} dataview The dataview object
@returns {HTMLElement} A button element to toggle the dataview.layerFilter value.
*/
function layerfilter(dataview) {
  const classList = ['flat', dataview.queryparams.filter ? 'active' : ''].join(
    ' '
  );

  return mapp.utils.html`<button
    class=${classList}
    onclick=${(e) => {
      const toggle = e.target.classList.toggle('active');
      dataview.layerFilter = toggle;
      dataview.queryparams.filter = toggle;
      dataview.update();
    }}>${mapp.dictionary.tabulator_layer_filter}`;
}
