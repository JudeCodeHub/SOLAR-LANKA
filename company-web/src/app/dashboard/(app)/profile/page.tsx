import { redirect } from "next/navigation";

/** The company profile is the first tab of Settings; old links still arrive here. */
export default function ProfilePage() {
  redirect("/dashboard/settings");
}
