import CategoryPage from "@/components/category/CategoryPage";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("text-tools");
export default function Page() { return <CategoryPage categoryId="text-tools"><CategoryInformation categoryId="text-tools" /></CategoryPage>; }
