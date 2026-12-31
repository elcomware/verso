# Running GitHub Actions on the owner's server

Only pushes to the protected main branch of the private repository may use these optional runners. Review checks, tags and manual builds use GitHub-hosted machines. The default remains hosted. No installation or repository setting change is part of merging this workflow.

## What can move

| Job | ARM server | x86-64 server |
| --- | --- | --- |
| Protected main checks and browser suites | Yes | Yes |
| Linux package | No. The check starts the x86-64 app | Yes |
| Windows package | Not tested | Yes |
| Android package | No. The pinned Android NDK 29 tools need x86-64 | Yes |
| macOS and iOS packages | No. Apple's tools need a Mac | No. Apple's tools need a Mac |

macOS and iOS packages stay on GitHub's macOS runner. They run only for release tags, manual runs and `[alpha]` commits.

## 1. Create the server

Only use the repository-level installer when every contributor able to submit workflows is trusted. A changed workflow can target a repository runner directly. A runner label alone provides no access control. For untrusted contributors, keep hosted runners or use an isolated, ephemeral runner group with workflow access restricted to the trusted main workflow. Do not attach a persistent repository runner in that case.

Use a separate server without access to customer data, production services or deployment credentials.

- Image: Canonical Ubuntu 24.04. The script refuses other systems.
- Trial credit: `VM.Standard.E5.Flex` or `VM.Standard.E4.Flex` with 8 OCPUs and 64 GB of memory. If OCI refuses that size, choose fewer OCPUs with 8 GB of memory for each. These are x86-64 shapes, so they build the Linux, Windows and Android packages too.
- Free ARM shape: `VM.Standard.A1.Flex` with 2 OCPUs and 12 GB of memory. It runs the checks but not the packages.
- The free `VM.Standard.E2.1.Micro` has 1 GB of memory, which is too small.
- Boot volume: 150 GB for the large server, 100 GB for the ARM one.
- Network: allow SSH on port 22 from your own address. The runner only makes outgoing HTTPS connections, so open nothing else.

Oracle [takes back paid trial servers](https://www.oracle.com/cloud/free/faq/) when the trial ends. Follow [Return to GitHub](#return-to-github) before that date. Oracle can also reclaim an Always Free server that stays idle for seven days. A runner that is rarely used can meet that rule.

## 2. Run the setup script

Copy [setup-runner.sh](../packaging/ci/setup-runner.sh) from your computer to the server, then connect:

```
scp setup-runner.sh ubuntu@SERVER_IP:
ssh ubuntu@SERVER_IP
sudo bash setup-runner.sh
```

The script installs the build tools, browser libraries and Google Chrome. It then checks the GitHub runner against its published checksum and registers one runner for every 4 processors and 8 GB of memory, up to six. OCI counts one x86-64 OCPU as two processors, so 8 OCPUs give four runners. Each runner has its own account without sudo and its own browser test port.

## 3. Paste the token

The script stops and asks for a token. Open [New self-hosted runner](https://github.com/elcomware/verso/settings/actions/runners/new) and copy the value after `--token` in the Configure section. It expires after one hour. Paste it only into the server.

Every runner should then show as Idle in [Runners](https://github.com/elcomware/verso/settings/actions/runners). They start again by themselves after a reboot.

## 4. Send the jobs there

Open [Actions variables](https://github.com/elcomware/verso/settings/variables/actions) and add:

| Name | Value | When |
| --- | --- | --- |
| `CI_RUNNER` | `verso-ci` | Always |
| `PACKAGE_RUNNER` | `verso-ci` | Only on an x86-64 server |

Inspect the next protected main run under Set up job. Confirm that pull requests continue to use ubuntu-24.04. Re-running an earlier job uses its original workflow.

## Return to GitHub

Do this at least a day before the server goes away. Otherwise jobs wait for a server that no longer exists, and GitHub fails them after 24 hours.

1. Delete `CI_RUNNER` and `PACKAGE_RUNNER` in [Actions variables](https://github.com/elcomware/verso/settings/variables/actions). New jobs use GitHub's runners from then on.
2. Let running jobs finish. Cancel any job still waiting for `verso-ci` in [Actions](https://github.com/elcomware/verso/actions), then push again to start a new check.
3. Check that the [Actions budget](https://github.com/settings/billing/budgets) allows new jobs.
4. Terminate the server and its boot volume in OCI. Nothing on it needs a backup. GitHub removes the offline runners by itself after a while.

To move to another server later, run the setup script there and add the variables again.

## Upkeep

- Each runner takes one job at a time. Other jobs wait for a free one.
- If the server is off, jobs wait for it. Delete the variables to use GitHub's runners meanwhile.
- The GitHub runner updates itself. Run `sudo apt update && sudo apt upgrade` monthly for Ubuntu and Chrome, and run the setup script again when a workflow needs a new system package.
- Check the disk with `df -h /`. Browser and Go caches grow over time.
- Do not make the repository public while a runner is attached. Strangers could then run code on the server through pull requests.
