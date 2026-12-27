import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
export async function testDatabase() {
  const sqlite=new DatabaseSync(":memory:");
  for(const name of ["0000_founder_content.sql","0001_founder_approval.sql"]){
    sqlite.exec(await readFile(new URL("../drizzle/"+name,import.meta.url),"utf8"));
  }
  const DB={
    prepare(sql){
      let values=[];
      return {
        bind(...args){values=args;return this},
        async first(){return sqlite.prepare(sql).get(...values)||null},
        async all(){return {results:sqlite.prepare(sql).all(...values)}},
        async run(){const result=sqlite.prepare(sql).run(...values);return{meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}}},
      };
    },
    async batch(statements){
      sqlite.exec("BEGIN IMMEDIATE");
      try{const result=[];for(const s of statements)result.push(await s.run());sqlite.exec("COMMIT");return result}
      catch(e){sqlite.exec("ROLLBACK");throw e}
    },
  };
  return {DB,sqlite};
}

