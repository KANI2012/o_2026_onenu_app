/* ここに、Supabase の「Project URL」と「anon public」キーを貼ります(手順書の手順4)。
   この2つは、公開されても大丈夫なものです(データは、ログインした2人だけが読める設定になっています)。 */
window.APP_CONFIG = {
  SUPABASE_URL: "https://rkmodebihkpgruizntbz.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJrbW9kZWJpaGtwZ3J1aXpudGJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3MTYyMzIsImV4cCI6MjExMzI5MjIzMn0.AzsCL2G7gpuGB4WrdAuailikO0MRvYhBDu1RVihP7rg",
  /* ログイン用の、見えない名前。変えなくて大丈夫です(Supabaseに作る2人のメールと同じにします) */
  ACCOUNTS: ["anata@example.com", "tomodachi@example.com"],
  /* メイン画面の画像を入れ替えたら、数字を1つ増やします(端末に残った古い画像を読み直すため) */
  ASSET_VERSION: 1
};
