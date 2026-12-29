// Schema names of attached packs. A schema name cannot be a parameter of a statement, so it is checked.

const SCHEMA = /^[a-z0-9_]+$/;

export function checkedSchema(schema: string): string {
  if (!SCHEMA.test(schema)) throw new RangeError('unknown schema name');
  return schema;
}
