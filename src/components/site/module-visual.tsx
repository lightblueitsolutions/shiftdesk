import { PhoneMock } from "./mocks/phone";
import { DashboardScreen, LeaveScreen, ReportsScreen, RequestsScreen, ScheduleScreen, TimesheetsScreen, WageScreen } from "./mocks/screens";
import { ProductScreen } from "./product-screen";

/** The product screen that best shows each module. */
export function ModuleVisual({ slug }: { slug: string }) {
  switch (slug) {
    case "doctors":
      return (
        <div className="relative mx-auto flex max-w-[420px] justify-center">
          <div aria-hidden="true" className="absolute inset-10 rounded-full bg-gradient-to-br from-[var(--teal)]/25 to-[var(--navy)]/20 blur-3xl" />
          <PhoneMock className="relative max-w-[320px]" />
        </div>
      );
    case "schedule":
      return <ProductScreen size="md"><ScheduleScreen /></ProductScreen>;
    case "shift-requests":
      return <ProductScreen size="md"><RequestsScreen /></ProductScreen>;
    case "timesheets":
      return <ProductScreen size="md"><TimesheetsScreen /></ProductScreen>;
    case "leave":
      return <ProductScreen size="md"><LeaveScreen /></ProductScreen>;
    case "wage-fee":
      return <ProductScreen size="md"><WageScreen /></ProductScreen>;
    case "reports":
      return <ProductScreen size="md"><ReportsScreen /></ProductScreen>;
    default:
      return <ProductScreen size="md"><DashboardScreen /></ProductScreen>;
  }
}
