
import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { TransactionsService } from './transactions/transactions.service';
import { WishlistService } from './wishlist/wishlist.service';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
	constructor(
		private readonly wishlistService: WishlistService,
		private readonly transactionsService: TransactionsService,
	) {}

	@Get()
	@Header('Content-Type', 'text/plain')
	getMetrics() {
		const wishlistCounters = this.wishlistService.getRuntimeCounters();
		const commissionCounters = this.transactionsService.getCommissionRuntimeCounters();
		const metrics = `
# HELP trading_uptime_seconds Trading service uptime in seconds
# TYPE trading_uptime_seconds counter
trading_uptime_seconds ${process.uptime()}

# HELP trading_memory_usage_bytes Trading service memory usage in bytes
# TYPE trading_memory_usage_bytes gauge
trading_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP trading_memory_total_bytes Trading service total memory in bytes
# TYPE trading_memory_total_bytes gauge
trading_memory_total_bytes ${process.memoryUsage().heapTotal}

# HELP trading_wishlist_advisor_toggle_attempt_total Advisor toggle-on attempts charged via billing economy
# TYPE trading_wishlist_advisor_toggle_attempt_total counter
trading_wishlist_advisor_toggle_attempt_total ${wishlistCounters.AdvisorToggleAttempt}

# HELP trading_wishlist_advisor_toggle_success_total Advisor consumptions persisted with ledger id
# TYPE trading_wishlist_advisor_toggle_success_total counter
trading_wishlist_advisor_toggle_success_total ${wishlistCounters.AdvisorToggleSuccess}

# HELP trading_wishlist_advisor_refund_success_total Advisor refunds completed from persisted ledger id
# TYPE trading_wishlist_advisor_refund_success_total counter
trading_wishlist_advisor_refund_success_total ${wishlistCounters.AdvisorRefundSuccess}

# HELP trading_wishlist_advisor_error_total Advisor charge/refund failures
# TYPE trading_wishlist_advisor_error_total counter
trading_wishlist_advisor_error_total ${wishlistCounters.AdvisorError}

# HELP trading_wishlist_agent_toggle_attempt_total Agent toggle-on attempts charged via billing economy
# TYPE trading_wishlist_agent_toggle_attempt_total counter
trading_wishlist_agent_toggle_attempt_total ${wishlistCounters.AgentToggleAttempt}

# HELP trading_wishlist_agent_toggle_success_total Agent consumptions persisted with ledger id
# TYPE trading_wishlist_agent_toggle_success_total counter
trading_wishlist_agent_toggle_success_total ${wishlistCounters.AgentToggleSuccess}

# HELP trading_wishlist_agent_refund_success_total Agent refunds completed from persisted ledger id
# TYPE trading_wishlist_agent_refund_success_total counter
trading_wishlist_agent_refund_success_total ${wishlistCounters.AgentRefundSuccess}

# HELP trading_wishlist_agent_error_total Agent charge/refund failures
# TYPE trading_wishlist_agent_error_total counter
trading_wishlist_agent_error_total ${wishlistCounters.AgentError}

# HELP trading_marketplace_commission_attempt_total Marketplace commission charge attempts
# TYPE trading_marketplace_commission_attempt_total counter
trading_marketplace_commission_attempt_total ${commissionCounters.AttemptTotal}

# HELP trading_marketplace_commission_retry_total Marketplace commission charge retries
# TYPE trading_marketplace_commission_retry_total counter
trading_marketplace_commission_retry_total ${commissionCounters.RetryTotal}

# HELP trading_marketplace_commission_success_total Marketplace commission charge successes
# TYPE trading_marketplace_commission_success_total counter
trading_marketplace_commission_success_total ${commissionCounters.SuccessTotal}

# HELP trading_marketplace_commission_error_total Marketplace commission charge failures
# TYPE trading_marketplace_commission_error_total counter
trading_marketplace_commission_error_total ${commissionCounters.ErrorTotal}

# HELP trading_marketplace_commission_timeout_total Marketplace commission charge timeout failures
# TYPE trading_marketplace_commission_timeout_total counter
trading_marketplace_commission_timeout_total ${commissionCounters.TimeoutTotal}

# HELP trading_marketplace_commission_transient_http_total Marketplace commission transient HTTP responses (retry-eligible)
# TYPE trading_marketplace_commission_transient_http_total counter
trading_marketplace_commission_transient_http_total ${commissionCounters.TransientHttpTotal}
		`.trim();

		return metrics;
	}
}
