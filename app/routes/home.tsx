import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";

export default function Home() {
  const t = useT();
  return (
    <Layout>
      <Heading>{t("home.title")}</Heading>
      <p>{t("home.intro")}</p>
    </Layout>
  );
}
