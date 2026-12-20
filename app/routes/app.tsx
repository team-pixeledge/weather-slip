import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <AppProvider
      apiKey={apiKey}
      // Stay on Polaris 1.x (react-router 4 defaults to Polaris 2 / Admin Next look).
      // Keep in step with polarisUrl in shopify.server.ts.
      polarisUrl="https://cdn.shopify.com/shopifycloud/polaris-1.js"
    >
      <s-app-nav>
        {/* rel="home" (App Bridge nav; missing from the React typings): the
            app's home, Orders, opens from the app name in the admin
            sidebar, with no separate "Orders" item. */}
        <s-link href="/app" {...({ rel: "home" } as object)}>
          Orders
        </s-link>
        <s-link href="/app/slip">Packing slip</s-link>
        <s-link href="/app/plans">Plans &amp; pricing</s-link>
        <s-link href="/app/settings">Settings</s-link>
        <s-link href="/app/snippets">Shopify templates</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
