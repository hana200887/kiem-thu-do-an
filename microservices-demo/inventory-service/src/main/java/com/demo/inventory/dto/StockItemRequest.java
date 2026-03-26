package com.demo.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record StockItemRequest(
        @NotBlank String sku,
        @NotNull @Min(1) Integer quantity
) {
}
