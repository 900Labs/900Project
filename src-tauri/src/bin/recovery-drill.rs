use std::{env, path::PathBuf};

use nine_hundred_project_lib::recovery_drill::{default_recovery_drill_root, run_recovery_drill};

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let command = parse_command(env::args().skip(1).collect())?;
    match command {
        Command::Run { root, force } => {
            let report = run_recovery_drill(&root, force).map_err(|error| error.to_string())?;
            print_json(&report)
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Command {
    Run { root: PathBuf, force: bool },
}

fn parse_command(args: Vec<String>) -> Result<Command, String> {
    if args.is_empty() {
        return Err(usage());
    }

    let mut root = default_recovery_drill_root();
    let mut force = false;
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
            _ => return Err(usage()),
        }
    }

    match args[0].as_str() {
        "run" => Ok(Command::Run { root, force }),
        _ => Err(usage()),
    }
}

fn print_json<T: serde::Serialize>(value: &T) -> Result<(), String> {
    let output = serde_json::to_string_pretty(value).map_err(|error| error.to_string())?;
    println!("{output}");
    Ok(())
}

fn usage() -> String {
    "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin recovery-drill -- run [--root <path>] [--force]".into()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::{default_recovery_drill_root, parse_command, Command};

    #[test]
    fn parses_run_command_with_default_root() {
        let command = parse_command(vec!["run".into()]).expect("parse run");
        assert_eq!(
            command,
            Command::Run {
                root: default_recovery_drill_root(),
                force: false,
            }
        );
    }

    #[test]
    fn parses_run_command_with_custom_root_and_force() {
        let command = parse_command(vec![
            "run".into(),
            "--root".into(),
            "artifacts/custom-recovery".into(),
            "--force".into(),
        ])
        .expect("parse run");
        assert_eq!(
            command,
            Command::Run {
                root: PathBuf::from("artifacts/custom-recovery"),
                force: true,
            }
        );
    }
}
