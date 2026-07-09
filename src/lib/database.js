// Cette couche imite l'API de Supabase pour minimiser les changements dans tes pages

function createQueryBuilder(table) {
  let state = {
    table,
    conditions: [],
    orderBy: null,
    mode: 'select',
    limitValue: null,
    single: false
  };

  const builder = {
    select(columns = '*') {
      return builder;
    },

    eq(column, value) {
      if (state.mode === 'update') {
        const updatePromise = window.electronAPI.db.update({
          table: state.table,
          id: value,
          data: state.updateData
        });
        updatePromise.select = () => updatePromise;
        return updatePromise;
      }
      if (state.mode === 'delete') {
        return window.electronAPI.db.delete({
          table: state.table,
          id: value
        });
      }
      state.conditions.push({ column, operator: '=', value });
      return builder;
    },

    neq(column, value) {
      state.conditions.push({ column, operator: '!=', value });
      return builder;
    },

    is(column, value) {
      state.conditions.push({ column, operator: value === null ? 'IS NULL' : '=', value });
      return builder;
    },

    in(column, values) {
      state.conditions.push({ column, operator: 'IN', value: values });
      return builder;
    },

    gt(column, value) {
      state.conditions.push({ column, operator: '>', value });
      return builder;
    },

    gte(column, value) {
      state.conditions.push({ column, operator: '>=', value });
      return builder;
    },

    lt(column, value) {
      state.conditions.push({ column, operator: '<', value });
      return builder;
    },

    lte(column, value) {
      state.conditions.push({ column, operator: '<=', value });
      return builder;
    },

    like(column, value) {
      state.conditions.push({ column, operator: 'LIKE', value });
      return builder;
    },

    order(column, options = {}) {
      const direction = options.ascending === false ? 'DESC' : 'ASC';
      state.orderBy = `${column} ${direction}`;
      return builder;
    },

    limit(n) {
      state.limitValue = n;
      return builder;
    },

    single() {
      state.single = true;
      return builder;
    },

    maybeSingle() {
      state.single = true;
      return builder;
    },

    insert(dataArray) {
      const rows = Array.isArray(dataArray) ? dataArray : [dataArray];
      const insertPromise = window.electronAPI.db.insert({ table: state.table, data: rows });
      insertPromise.select = () => insertPromise;
      insertPromise.single = () => insertPromise.then(result => ({
        ...result,
        data: Array.isArray(result.data) ? (result.data[0] || null) : result.data
      }));
      return insertPromise;
    },

    update(data) {
      state.mode = 'update';
      state.updateData = data;
      return builder;
    },

    delete() {
      state.mode = 'delete';
      return builder;
    },

    then(resolve, reject) {
      window.electronAPI.db.select({
        table: state.table,
        conditions: state.conditions,
        orderBy: state.orderBy,
        limit: state.limitValue
      }).then((result) => {
        if (state.single && result.data) {
          resolve({ data: result.data[0] || null, error: result.error });
        } else {
          resolve(result);
        }
      }).catch(reject);
    }
  };

  return builder;
}

export const supabase = {
  from(table) {
    return createQueryBuilder(table);
  }
};