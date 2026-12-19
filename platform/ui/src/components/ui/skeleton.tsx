import * as React from "react";

import { cn } from "../../lib/utils.js";

// shadcn/ui (new-york v4)
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("bg-accent animate-pulse rounded-md", className)} {...props} />;
}

export { Skeleton };
