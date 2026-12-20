# Security

## Reporting a problem

Please report a security problem privately, not in a public issue: on GitHub, open this repository's **Security** tab and choose **Report a vulnerability**. Include what you found, how to reproduce it, and which version (`package.json`) you ran.

You can expect a reply within a week. This is a one-person project, so a fix may take longer; you will be told what is planned.

## What to report

ERIC needs no API key, so the main things to protect are the user's computer and the server's own access controls, for example:

- The HTTP transport answering requests from another computer without `MCP_AUTH_TOKEN`, the secret appearing in output, logs or an error message, or a web page being able to call the server.
- Text from a record being run as script or markup in a view, or a view loading content it should not.
- A request that makes the server contact a host it should not.

The server keeps nothing on disk (see "What the server keeps" in the README).

## Supported versions

Only the latest commit on `main` gets fixes.
