export type FakeRow = Record<string, unknown>;

export type FakeTable = {
  /** Columns that exist in the table. Selecting or filtering any other column fails like PostgREST. */
  columns: readonly string[];
  rows: FakeRow[];
};

export type FakeQueryLog = {
  table: string;
  select: string;
  filters: Array<[string, 'eq' | 'in', unknown]>;
};

type Result = {data: unknown; error: null | {code: string; message: string}};

/**
 * Read-only in-memory stand-in for the Supabase client. Filters, ordering and
 * ranges are really applied, so scoping and tenant tests exercise the actual
 * query semantics instead of canned responses. It never touches the network.
 */
export function createFakeSupabase(tables: Record<string, FakeTable>) {
  const queries: FakeQueryLog[] = [];

  function from(tableName: string) {
    const table = tables[tableName];
    const log: FakeQueryLog = {table: tableName, select: '*', filters: []};
    let orderBy: string | undefined;
    let range: [number, number] | undefined;
    const predicates: Array<(row: FakeRow) => boolean> = [];
    let invalidColumn: string | undefined;

    const requireColumn = (column: string) => {
      if (!table || !table.columns.includes(column)) invalidColumn ??= column;
    };

    function execute(single: boolean): Result {
      if (!table) return {data: null, error: {code: '42P01', message: `unknown table ${tableName}`}};
      if (invalidColumn) return {data: null, error: {code: '42703', message: `unknown column ${invalidColumn}`}};
      let rows = table.rows.filter((row) => predicates.every((predicate) => predicate(row)));
      if (orderBy) {
        const column = orderBy;
        rows = [...rows].sort((a, b) => String(a[column]).localeCompare(String(b[column])));
      }
      if (range) rows = rows.slice(range[0], range[1] + 1);
      const columns = log.select === '*' ? [...table.columns] : log.select.split(',').map((column) => column.trim());
      const projected = rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])));
      if (single) {
        if (projected.length > 1) return {data: null, error: {code: 'PGRST116', message: 'multiple rows'}};
        return {data: projected[0] ?? null, error: null};
      }
      return {data: projected, error: null};
    }

    const builder = {
      select(columns: string) {
        log.select = columns;
        columns.split(',').map((column) => column.trim()).forEach((column) => { if (column !== '*') requireColumn(column); });
        return builder;
      },
      eq(column: string, value: unknown) {
        requireColumn(column);
        log.filters.push([column, 'eq', value]);
        predicates.push((row) => row[column] === value);
        return builder;
      },
      in(column: string, values: unknown[]) {
        requireColumn(column);
        log.filters.push([column, 'in', values]);
        predicates.push((row) => values.includes(row[column]));
        return builder;
      },
      order(column: string) {
        requireColumn(column);
        orderBy = column;
        return builder;
      },
      range(fromIndex: number, toIndex: number) {
        range = [fromIndex, toIndex];
        return builder;
      },
      maybeSingle: () => Promise.resolve(execute(true)),
      single: () => Promise.resolve(execute(true)),
      then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(execute(false)).then(resolve, reject),
    };
    queries.push(log);
    return builder;
  }

  return {client: {from}, queries};
}
