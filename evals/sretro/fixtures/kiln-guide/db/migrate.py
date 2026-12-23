import argparse

parser = argparse.ArgumentParser()
parser.add_argument("--env", choices=["dev", "test"], required=True)
args = parser.parse_args()
