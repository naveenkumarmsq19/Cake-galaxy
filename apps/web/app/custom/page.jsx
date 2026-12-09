import CakeStudio from "../../src/screens/CakeStudio";
import { pageMetadata, breadcrumbs } from "../../src/seo/site.mjs";
import { StructuredData } from "../../src/components/SearchContent";

export const metadata = pageMetadata({ title: "Custom Cake Designs in Bengaluru", description: "Browse Cake Galaxy designs in Bengaluru or upload a reference photo to see compatible sizes, flavours and a price for supported cakes.", path: "/custom/" });
export default function Page() { return <><StructuredData data={breadcrumbs([{ name: "Custom cake designs", path: "/custom/" }])}/><CakeStudio/></>; }
