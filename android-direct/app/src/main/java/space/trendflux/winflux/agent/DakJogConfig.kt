package space.trendflux.winflux.agent

/**
 * Supabase profile discovered from the active DakJog project.
 * This is deliberately separate from Config.DATA_URL: the legacy WinFlux web API and
 * PIN sign-in contracts are NOT compatible. Never use this profile for writes or sign-in
 * until the backend contract has been implemented and independently verified.
 */
object DakJogConfig {
    const val PROJECT_REF = "wfsnehebhvygwbtzteys"
    const val DATA_URL = "https://wfsnehebhvygwbtzteys.supabase.co"
    // Publishable client key, not a service role or privileged key. Server-side RLS applies.
    const val PUBLIC_KEY = "sb_publishable_htCjHEP4S_oyoW2zSMMqiw_93X1_BkW"
}
