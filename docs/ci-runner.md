# Running GitHub Actions on the owner's server

GitHub does not charge for jobs that run on your own machine. The workflows can send most Verso jobs to an Oracle Cloud (OCI) server. Nothing moves until you set the repository variables in step 4. Delete those variables to return to GitHub's runners.

## What can move

| Job | ARM server | x86-64 server |
| --- | --- | --- |
| Pull request checks, browser suites and main branch checks | Yes | Yes |
| Linux package | No. The check starts the x86-64 app | Yes |
| Windows package | Not tested | Yes |
| Android package | No. The pinned Android NDK 29 tools need x86-64 | Yes |
| macOS and iOS packages | No. Apple's tools need a Mac | No. Apple's tools need a Mac |

macOS and iOS packages stay on GitHub's macOS runner. They run only for release tags, manual runs and `[alpha]` commits.

## 1. Create the server

Use a separate server for this. Code from every pull request runs on it, so do not share it with the account service, a database or anything public.

- Image: Canonical Ubuntu 24.04. The script refuses other systems.
- Free ARM shape: `VM.Standard.A1.Flex` with 2 OCPUs and 12 GB of memory.
- Paid x86-64 shape: a Flex shape with at least 2 OCPUs and 8 GB. The free `VM.Standard.E2.1.Micro` has 1 GB of memory, which is too small.
- Boot volume: 100 GB.
- Network: allow SSH on port 22 from your own address. The runner only makes outgoing HTTPS connections, so open nothing else.

Oracle can reclaim an Always Free server that stays idle for seven days. A runner that is rarely used can meet that rule.

## 2. Run the setup script

Copy [setup-runner.sh](../packaging/ci/setup-runner.sh) from your computer to the server, then connect:

```
scp setup-runner.sh ubuntu@SERVER_IP:
ssh ubuntu@SERVER_IP
sudo bash setup-runner.sh
```

The script installs the build tools, browser libraries and Google Chrome. It then creates a `verso-ci` account without sudo and checks the GitHub runner against its published checksum.

## 3. Paste the token

The script stops and asks for a token. Open [New self-hosted runner](https://github.com/elcomware/verso/settings/actions/runners/new) and copy the value after `--token` in the Configure section. It expires after one hour. Paste it only into the server.

The server should then show as Idle in [Runners](https://github.com/elcomware/verso/settings/actions/runners). It starts again by itself after a reboot.

## 4. Send the jobs there

Open [Actions variables](https://github.com/elcomware/verso/settings/variables/actions) and add:

| Name | Value | When |
| --- | --- | --- |
| `CI_RUNNER` | `verso-ci` | Always |
| `PACKAGE_RUNNER` | `verso-ci` | Only on an x86-64 server |

Then open a pull request or push to an open one. Re-running an old check uses the old workflow file. The job log names the server under Set up job.

## Upkeep

- One server runs one job at a time. Other jobs wait, and GitHub fails a job that waits more than 24 hours.
- If the server is off, jobs wait for it. Delete the variables to use GitHub's runners meanwhile.
- The GitHub runner updates itself. Run `sudo apt update && sudo apt upgrade` monthly for Ubuntu and Chrome, and run the setup script again when a workflow needs a new system package.
- Check the disk with `df -h /`. Browser and Go caches grow over time.
- Do not make the repository public while a runner is attached. Strangers could then run code on the server through pull requests.
