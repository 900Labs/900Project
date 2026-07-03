use std::{env, path::PathBuf};

use nine_hundred_project_lib::compatibility_matrix::{
    default_compatibility_matrix_root, run_compatibility_matrix,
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
        Command::Run { root, force } => {
            let report =
                run_compatibility_matrix(&root, force).map_err(|error| error.to_string())?;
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

    let mut root = default_compatibility_matrix_root();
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
    "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin compatibility-matrix -- run [--root <path>] [--force]".into()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::{default_compatibility_matrix_root, parse_command, Command};

    #[test]
    fn parses_run_command_with_default_root() {
        let command = parse_command(vec!["run".into()]).expect("parse run");
        assert_eq!(
            command,
            Command::Run {
                root: default_compatibility_matrix_root(),
                force: false,
            }
        );
    }

    #[test]
    fn parses_run_command_with_custom_root() {
        let command = parse_command(vec![
            "run".into(),
            "--root".into(),
            "artifacts/custom".into(),
            "--force".into(),
        ])
        .expect("parse run");
        assert_eq!(
            command,
            Command::Run {
                root: PathBuf::from("artifacts/custom"),
                force: true,
            }
        );
    }
}
