# The same table, queues and bucket the application creates locally, expressed as OpenTofu.
# Endpoints are variables that default to the local emulators and are validated to stay local,
# so this cannot be applied to a real (billable) AWS account.
terraform {
  required_version = ">= 1.8"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

variable "dynamodb_endpoint" {
  type    = string
  default = "http://dynamodb:8000"
  validation {
    condition     = can(regex("^http://(dynamodb|moto|localhost|127\\.0\\.0\\.1)(:\\d+)?$", var.dynamodb_endpoint))
    error_message = "Only local emulator endpoints are allowed."
  }
}
variable "sqs_endpoint" {
  type    = string
  default = "http://elasticmq:9324"
  validation {
    condition     = can(regex("^http://(elasticmq|moto|localhost|127\\.0\\.0\\.1)(:\\d+)?$", var.sqs_endpoint))
    error_message = "Only local emulator endpoints are allowed."
  }
}
variable "s3_endpoint" {
  type    = string
  default = "http://seaweedfs:8333"
  validation {
    condition     = can(regex("^http://(seaweedfs|moto|localhost|127\\.0\\.0\\.1)(:\\d+)?$", var.s3_endpoint))
    error_message = "Only local emulator endpoints are allowed."
  }
}
variable "name_prefix" {
  type    = string
  default = ""
}

variable "manage_queues" {
  type        = bool
  default     = true
  description = "Set false when pointing at ElasticMQ, which does not report MessageRetentionPeriod or MaximumMessageSize (the provider waits for both). scripts/tofu-verify.sh applies everything against Moto instead."
}

provider "aws" {
  region                      = "us-east-1"
  access_key                  = "local"
  secret_key                  = "local"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true
  s3_use_path_style           = true
  endpoints {
    dynamodb = var.dynamodb_endpoint
    sqs      = var.sqs_endpoint
    s3       = var.s3_endpoint
  }
}

locals {
  definition = jsondecode(file("${path.module}/../tables.json"))
  tables     = { for t in local.definition.tables : t.name => t }
  queues     = var.manage_queues ? { for q in local.definition.queues : q.name => q } : {}
}

resource "aws_dynamodb_table" "this" {
  for_each     = local.tables
  name         = "${var.name_prefix}${each.key}"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = each.value.hashKey
  range_key    = each.value.rangeKey

  dynamic "attribute" {
    for_each = each.value.attributes
    content {
      name = attribute.key
      type = attribute.value
    }
  }
  dynamic "global_secondary_index" {
    for_each = each.value.globalSecondaryIndexes
    iterator = global_secondary_index
    content {
      name            = global_secondary_index.value.name
      hash_key        = global_secondary_index.value.hashKey
      range_key       = global_secondary_index.value.rangeKey
      projection_type = "ALL"
    }
  }
  ttl {
    attribute_name = each.value.ttlAttribute
    enabled        = true
  }
}

resource "aws_sqs_queue" "dead" {
  for_each = local.queues
  name     = "${var.name_prefix}${each.value.deadLetter}"
}

resource "aws_sqs_queue" "this" {
  for_each                   = local.queues
  name                       = "${var.name_prefix}${each.key}"
  visibility_timeout_seconds = each.value.visibilityTimeoutSeconds
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dead[each.key].arn
    maxReceiveCount     = each.value.maxReceiveCount
  })
}

resource "aws_s3_bucket" "this" {
  for_each = toset(local.definition.buckets)
  bucket   = "${var.name_prefix}${each.value}"
}
