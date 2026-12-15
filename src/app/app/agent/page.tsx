import { getT } from "@/lib/locale";

// Agent: a place held for the project agent. Nothing on it yet.
export default async function AgentPage() {
  const t = await getT();
  return (
    <main id="main" className="page agent-page">
      <h1>{t("app.agent")}</h1>
      <p className="agent-lead">{t("agent.lead")}</p>
      <p className="agent-empty">{t("agent.empty")}</p>
    </main>
  );
}
