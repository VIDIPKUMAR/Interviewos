import type { AppProps } from "next/app";
import Head from "next/head";
import { ClerkProvider } from "@clerk/nextjs";
import { light } from "@clerk/themes";
import { useRouter } from "next/router";
import Navbar from "../components/shared/Navbar";
import "../styles/globals.css";

const PAGES_WITHOUT_NAVBAR = ["/"];

function AppContent({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const showNavbar = !PAGES_WITHOUT_NAVBAR.includes(router.pathname);

  return (
    <>
      <Head>
        <title>InterviewOS — Ace Your Technical Interviews</title>
        <meta
          name="description"
          content="AI-powered interview simulation platform."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {showNavbar && <Navbar />}
      <Component {...pageProps} />
    </>
  );
}

export default function App(props: AppProps) {
  const { Component, pageProps } = props;

  return (
    <ClerkProvider
      appearance={{
        baseTheme: light,
        variables: {
          colorPrimary: "#6366f1",
          colorBackground: "#ffffff",
          colorText: "#1f2937",
          colorTextSecondary: "#6b7280",
          borderRadius: "0.75rem",
        },
        elements: {
          card: "bg-white border border-gray-200 shadow-xl",
          headerTitle: "text-gray-900",
          headerSubtitle: "text-gray-600",
          formButtonPrimary: "bg-indigo-600 hover:bg-indigo-700 text-white",
          socialButtonsBlockButton: "border border-gray-300 hover:bg-gray-50",
          formFieldLabel: "text-gray-700",
          formFieldInput: "bg-white border-gray-300 text-gray-900",
          footerActionLink: "text-indigo-600 hover:text-indigo-800",
          userButtonPopoverCard: "bg-white border border-gray-200 shadow-xl",
          userButtonPopoverActionButton: "text-gray-700 hover:bg-gray-100",
          userButtonPopoverActionButtonText: "text-gray-700",
          userProfileRoot: "bg-gray-50",
          userProfileCard: "bg-white border border-gray-200",
          userProfileNavbar: "bg-white border-b border-gray-200",
          userProfileNavbarItem: "text-gray-600 hover:text-gray-900",
          userProfileNavbarItemActive:
            "text-indigo-600 border-b-2 border-indigo-600",
          userProfileFormFieldInput: "bg-white border-gray-300 text-gray-900",
          userProfileSection: "bg-white border border-gray-200",
          userProfileSectionTitle: "text-gray-900",
          userProfileSectionItemLabel: "text-gray-600",
          userProfileSectionItemValue: "text-gray-900",
        },
      }}
      {...props}
    >
      <AppContent Component={Component} pageProps={pageProps} />
    </ClerkProvider>
  );
}
