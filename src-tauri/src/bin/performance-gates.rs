use std::{env, path::PathBuf};

use nine_hundred_project_lib::performance_harness::{
    default_performance_fixture_root, run_performance_gates, write_performance_fixture_library,
};

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let command = parse_command(env::args().skip(1).collect())?;
    match command {
        Command::Refresh { root, force } => {
            let catalog = write_performance_fixture_library(&root, force)
                .map_err(|error| error.to_string())?;
            print_json(&catalog)
        }
        Command::Run {
            root,
            refresh,
            force,
        } => {
            if refresh {
                write_performance_fixture_library(&root, force)
                    .map_err(|error| error.to_string())?;
            }
            let report = run_performance_gates(&root).map_err(|error| error.to_string())?;
            print_json(&report)
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Command {
    Refresh {
        root: PathBuf,
        force: bool,
    },
    Run {
        root: PathBuf,
        refresh: bool,
        force: bool,
    },
}

fn parse_command(args: Vec<String>) -> Result<Command, String> {
    if args.is_empty() {
        return Err(usage());
    }

    let mut root = default_performance_fixture_root();
    let mut force = false;
    let mut refresh = false;
    let mut index = 1usize;

    while index < args.len() {
        match args[index].as_str() {
            "--root" => {
                let value = args.get(index + 1).ok_or_else(usage)?;
                root = PathBuf::from(value);
                index += 2;
            }
            "--force" => {
                force = true;
                index += 1;
            }
            "--refresh" => {
                refresh = true;
                index += 1;
            }
            _ => return Err(usage()),
        }
    }

    match args[0].as_str() {
        "refresh" => Ok(Command::Refresh { root, force }),
        "run" => Ok(Command::Run {
            root,
            refresh,
            force,
        }),
        _ => Err(usage()),
    }
}

fn print_json<T: serde::Serialize>(value: &T) -> Result<(), String> {
    let output = serde_json::to_string_pretty(value).map_err(|error| error.to_string())?;
    println!("{output}");
    Ok(())
}

fn usage() -> String {
    "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- <refresh|run> [--root <path>] [--force] [--refresh]".into()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::{parse_command, Command};
    use nine_hundred_project_lib::performance_harness::default_performance_fixture_root;

    #[test]
    fn parses_refresh_command() {
        let command = parse_command(vec![
            "refresh".into(),
            "--root".into(),
            "artifacts/custom".into(),
            "--force".into(),
        ])
        .expect("parse refresh");
        assert_eq!(
            command,
            Command::Refresh {
                root: PathBuf::from("artifacts/custom"),
                force: true,
            }
        );
    }

    #[test]
    fn parses_run_command_with_default_root() {
        let command = parse_command(vec!["run".into()]).expect("parse run");
        assert_eq!(
            command,
            Command::Run {
                root: default_performance_fixture_root(),
                refresh: false,
                force: false,
            }
        );
    }

    #[test]
    fn parses_run_command_with_refresh() {
        let command = parse_command(vec!["run".into(), "--refresh".into(), "--force".into()])
            .expect("parse run with refresh");
        assert_eq!(
            command,
            Command::Run {
                root: default_performance_fixture_root(),
                refresh: true,
                force: true,
            }
        );
    }
}
