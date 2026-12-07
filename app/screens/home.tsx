import { Empty, Page } from "@slice/kit";

export default function Home() {
  return (
    <Page fill title="Schedules">
      <Empty title="Not built yet">
        <p>The schedules you are part of will be listed here.</p>
      </Empty>
    </Page>
  );
}
