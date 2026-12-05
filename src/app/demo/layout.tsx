import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LifeOS demo | Try it with sample data",
  description: "Try LifeOS instantly with sample data: tasks, calendar, money, goals, career tracker and Nova, the voice AI assistant. No sign-up needed.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
