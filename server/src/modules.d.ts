// wrangler.jsonc の rules で、.hmp を中身そのまま（ArrayBuffer）として読み込む
declare module "*.hmp" {
  const data: ArrayBuffer;
  export default data;
}
