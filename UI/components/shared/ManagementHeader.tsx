import type { ReactNode } from "react";

export default function ManagementHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="management-page-header">
      <div className="management-page-intro">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="management-page-actions">{children}</div>}
    </header>
  );
}
