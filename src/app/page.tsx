import { AppHeader } from "@/components/layout/app-header";
import { HomeWorkspace } from "@/components/home/home-workspace";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <HomeWorkspace />
      </main>
    </div>
  );
}
