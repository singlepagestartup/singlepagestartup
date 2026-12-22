export interface IComponentProps {
  value: Record<string, unknown>;
  showSeo?: boolean;
  language?: string;
  onChange: (value: Record<string, unknown>) => void;
  onValidityChange?: (valid: boolean) => void;
}
