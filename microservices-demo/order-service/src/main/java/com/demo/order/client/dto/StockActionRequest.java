package com.demo.order.client.dto;

import java.util.List;

public record StockActionRequest(Long orderId, List<StockItemRequest> items) {
}
