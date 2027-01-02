import { Component as EmployeePayout } from "./employee-payout";
import { Component as MoneyBalance } from "./money-balance";
import { Component as MoneyOperation } from "./money-operation";
import { Component as MoneyCreateRevenue } from "./money-create-revenue";
import { Component as MoneyAssignments } from "./money-assignments";
import { Component as MoneySettings } from "./money-settings";
import { Component as MoneyHeader } from "./money-header";
import { Component as MoneyList } from "./money-list";
import { Component as DepositOption } from "./deposit-option";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";

export const variants = {
  "employee-payout": EmployeePayout,
  "money-balance": MoneyBalance,
  "money-operation": MoneyOperation,
  "money-create-revenue": MoneyCreateRevenue,
  "money-assignments": MoneyAssignments,
  "money-settings": MoneySettings,
  "money-header": MoneyHeader,
  "money-list": MoneyList,
  "deposit-option": DepositOption,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
};
