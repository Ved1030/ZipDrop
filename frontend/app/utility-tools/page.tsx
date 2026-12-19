import CategoryPage from "@/components/category/CategoryPage";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("utility-tools");
export default function Page() { return <CategoryPage categoryId="utility-tools"><CategoryInformation categoryId="utility-tools" /></CategoryPage>; }
