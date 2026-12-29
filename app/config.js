// Supabase project settings. The anon key is safe to publish: row-level security
// in schema.sql decides what each signed-in person can read and write.
// Never put the service-role key in this file.
window.APP_CONFIG = {
  supabaseUrl: "YOUR-PROJECT-URL",
  supabaseAnonKey: "YOUR-ANON-KEY"
};
