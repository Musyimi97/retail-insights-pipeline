# ============================================================
# Retail Insights Platform — AWS Infrastructure
# ============================================================
# This Terraform configuration provisions the cloud equivalent
# of the local Docker-based stack:
#
#   Local Docker         →  AWS Equivalent
#   ─────────────────────────────────────────
#   Express (ingestion)  →  API Gateway + Lambda
#   Redis + BullMQ       →  SQS
#   Express (worker)     →  Lambda (SQS trigger)
#   PostgreSQL           →  RDS PostgreSQL
#   Express (analytics)  →  API Gateway + Lambda
# ============================================================

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # In production, use remote state (S3 + DynamoDB)
  # backend "s3" {
  #   bucket         = "retail-insights-terraform-state"
  #   key            = "infrastructure/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "terraform-locks"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "retail-insights-platform"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# ========================
# Data Sources
# ========================
data "aws_availability_zones" "available" {
  state = "available"
}

data "aws_caller_identity" "current" {}

# ========================
# Networking — VPC
# ========================
module "vpc" {
  source = "./modules/vpc"

  project_name       = var.project_name
  environment        = var.environment
  vpc_cidr           = var.vpc_cidr
  availability_zones = slice(data.aws_availability_zones.available.names, 0, 2)
}

# ========================
# Database — RDS PostgreSQL
# ========================
module "rds" {
  source = "./modules/rds"

  project_name       = var.project_name
  environment        = var.environment
  vpc_id             = module.vpc.vpc_id
  private_subnet_ids = module.vpc.private_subnet_ids
  db_name            = var.db_name
  db_username        = var.db_username
  db_password        = var.db_password
  instance_class     = var.db_instance_class
}

# ========================
# Queue — SQS
# ========================
module "sqs" {
  source = "./modules/sqs"

  project_name = var.project_name
  environment  = var.environment
}

# ========================
# Compute — Lambda Functions
# ========================
module "lambda" {
  source = "./modules/lambda"

  project_name       = var.project_name
  environment        = var.environment
  vpc_id             = module.vpc.vpc_id
  private_subnet_ids = module.vpc.private_subnet_ids
  sqs_queue_arn      = module.sqs.queue_arn
  sqs_queue_url      = module.sqs.queue_url
  db_host            = module.rds.endpoint
  db_name            = var.db_name
  db_username        = var.db_username
  db_password        = var.db_password
  security_group_id  = module.rds.security_group_id
}
