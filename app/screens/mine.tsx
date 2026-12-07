import { Empty, Page } from "@slice/kit";

export default function Mine() {
  return (
    <Page fill title="My week">
      <Empty title="Not built yet">
        <p>The times you are busy will be marked here.</p>
      </Empty>
    </Page>
  );
}
